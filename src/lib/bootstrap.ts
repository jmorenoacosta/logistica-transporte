import { sql } from "drizzle-orm";
import { db } from "@/db";
import { hashPin } from "@/lib/pin";
import { DEFAULT_PARAMS } from "@/lib/planner";

/**
 * Auto-reparación del sistema: garantiza esquema y datos semilla.
 * Se ejecuta una sola vez por proceso, antes de cualquier autenticación,
 * de modo que un reinicio de la base jamás deje la app sin accesos.
 */

let bootstrapPromise: Promise<void> | null = null;

const SEED_USERS = [
  { username: "admin", name: "Alexa Robles", role: "admin", pin: "1234", vehicle: null, plate: null },
  { username: "laura", name: "Laura Méndez", role: "conductor", pin: "1001", vehicle: "Camión 3.5 t caja seca", plate: "MX-412-880" },
  { username: "carlos", name: "Carlos Ortiz", role: "conductor", pin: "1002", vehicle: "Sprinter de carga 1.5 t", plate: "MX-325-465" },
  { username: "anasofia", name: "Ana Sofía Reyes", role: "conductor", pin: "1003", vehicle: "Camión refrigerado 5 t", plate: "MX-518-207" },
  { username: "jorge", name: "Jorge Salinas", role: "conductor", pin: "1004", vehicle: "Tractocamión plataforma 32 t", plate: "MX-733-914" },
  { username: "marta", name: "Marta Fuentes", role: "conductor", pin: "1005", vehicle: "Camión 3.5 t caja seca", plate: "MX-291-538" },
  { username: "ivan", name: "Iván Delgado", role: "conductor", pin: "1006", vehicle: "Sprinter de carga 1.5 t", plate: "MX-604-172" },
  { username: "paola", name: "Paola Cruz", role: "conductor", pin: "1007", vehicle: "Camión refrigerado 5 t", plate: "MX-480-356" },
  { username: "hector", name: "Héctor Zamora", role: "conductor", pin: "1008", vehicle: "Camión 3.5 t caja seca", plate: "MX-367-641" },
];

const SEED_COMPANIES = [
  { name: "TecnoNorte", normalized: "tecnonorte", address: "Av. Industria 120", city: "Querétaro", cityCode: "QRO", country: "MX" },
  { name: "FarmaCentral", normalized: "farmacentral", address: "Calz. de Guadalupe 45", city: "Ciudad de México", cityCode: "CDMX", country: "MX" },
  { name: "AgroValle", normalized: "agrovalle", address: "Cra 30 #10-20", city: "Guadalajara", cityCode: "GDL", country: "MX" },
  { name: "Industrias del Norte", normalized: "industrias del norte", address: "Blvd. Díaz Ordaz 88", city: "Monterrey", cityCode: "MTY", country: "MX" },
  { name: "Cementos del Golfo", normalized: "cementos del golfo", address: "Carretera a Veracruz km 12", city: "Puebla", cityCode: "PUE", country: "MX" },
];

async function run(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS shipments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code text NOT NULL,
      phrase text NOT NULL,
      origin text NOT NULL,
      destination text NOT NULL,
      origin_code text NOT NULL,
      dest_code text NOT NULL,
      cargo_label text NOT NULL,
      quantity integer NOT NULL DEFAULT 4,
      unit text NOT NULL DEFAULT 'pallets',
      priority text NOT NULL DEFAULT 'estandar',
      refrigerated boolean NOT NULL DEFAULT false,
      vehicle text NOT NULL,
      driver text NOT NULL,
      plate text NOT NULL,
      distance_km integer NOT NULL DEFAULT 0,
      transit_min integer NOT NULL DEFAULT 0,
      cost_mxn integer NOT NULL DEFAULT 0,
      status text NOT NULL DEFAULT 'programado',
      pickup_at timestamp NOT NULL,
      delivery_at timestamp NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`ALTER TABLE shipments ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'MX'`);
  await db.execute(sql`ALTER TABLE shipments ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'MXN'`);
  await db.execute(sql`ALTER TABLE shipments ADD COLUMN IF NOT EXISTS origin_company text`);
  await db.execute(sql`ALTER TABLE shipments ADD COLUMN IF NOT EXISTS origin_address text`);
  await db.execute(sql`ALTER TABLE shipments ADD COLUMN IF NOT EXISTS destination_company text`);
  await db.execute(sql`ALTER TABLE shipments ADD COLUMN IF NOT EXISTS destination_address text`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS schedule_steps (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      shipment_id uuid NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
      order_index integer NOT NULL,
      title text NOT NULL,
      detail text NOT NULL,
      location text NOT NULL,
      starts_at timestamp NOT NULL,
      duration_min integer NOT NULL DEFAULT 30,
      icon text NOT NULL DEFAULT 'box',
      status text NOT NULL DEFAULT 'pendiente'
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS companies (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL,
      normalized_name text NOT NULL,
      address text NOT NULL,
      city text NOT NULL,
      city_code text NOT NULL,
      country text NOT NULL DEFAULT 'MX',
      contact_name text,
      contact_phone text,
      active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS companies_country_normalized_name_idx ON companies(country, normalized_name)`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      username text NOT NULL UNIQUE,
      name text NOT NULL,
      role text NOT NULL,
      pin_hash text NOT NULL,
      plate text,
      vehicle text,
      active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS sessions (
      token text PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at timestamp NOT NULL DEFAULT now(),
      expires_at timestamp NOT NULL
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS settings (
      key text PRIMARY KEY,
      value text NOT NULL,
      updated_at timestamp NOT NULL DEFAULT now()
    )`);

  for (const r of SEED_USERS) {
    await db.execute(
      sql`INSERT INTO users (id, username, name, role, pin_hash, plate, vehicle, active)
          VALUES (gen_random_uuid(), ${r.username}, ${r.name}, ${r.role}, ${hashPin(r.pin, r.username)}, ${r.vehicle}, ${r.plate}, true)
          ON CONFLICT (username) DO NOTHING`,
    );
  }
  await db.execute(sql`INSERT INTO settings (key, value) VALUES ('country', 'MX') ON CONFLICT (key) DO NOTHING`);
  for (const c of SEED_COMPANIES) {
    await db.execute(
      sql`INSERT INTO companies (id, name, normalized_name, address, city, city_code, country, active)
          VALUES (gen_random_uuid(), ${c.name}, ${c.normalized}, ${c.address}, ${c.city}, ${c.cityCode}, ${c.country}, true)
          ON CONFLICT (country, normalized_name) DO NOTHING`,
    );
  }
  for (const [k, v] of Object.entries(DEFAULT_PARAMS)) {
    await db.execute(sql`INSERT INTO settings (key, value) VALUES (${k}, ${String(v)}) ON CONFLICT (key) DO NOTHING`);
  }
}

export function ensureBootstrap(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      let lastErr: unknown = null;
      // La BD puede tardar unos ms en despertar con el sandbox: reintentos cortos.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await run();
          return;
        } catch (err) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
      throw lastErr;
    })().catch((err) => {
      bootstrapPromise = null; // permite reintentar en la siguiente petición
      throw err;
    });
  }
  return bootstrapPromise;
}

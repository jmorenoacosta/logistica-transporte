import { sql } from "drizzle-orm";
import { db } from "../src/db/index.ts";
import { hashPin } from "../src/lib/pin.ts";
import { DEFAULT_PARAMS } from "../src/lib/planner.ts";

const roster: {
  username: string;
  name: string;
  role: "admin" | "conductor";
  pin: string;
  vehicle?: string;
  plate?: string;
}[] = [
  { username: "admin", name: "Alexa Robles", role: "admin", pin: "1234" },
  { username: "laura", name: "Laura Méndez", role: "conductor", pin: "1001", vehicle: "Camión 3.5 t caja seca", plate: "MX-412-880" },
  { username: "carlos", name: "Carlos Ortiz", role: "conductor", pin: "1002", vehicle: "Sprinter de carga 1.5 t", plate: "MX-325-465" },
  { username: "anasofia", name: "Ana Sofía Reyes", role: "conductor", pin: "1003", vehicle: "Camión refrigerado 5 t", plate: "MX-518-207" },
  { username: "jorge", name: "Jorge Salinas", role: "conductor", pin: "1004", vehicle: "Tractocamión plataforma 32 t", plate: "MX-733-914" },
  { username: "marta", name: "Marta Fuentes", role: "conductor", pin: "1005", vehicle: "Camión 3.5 t caja seca", plate: "MX-291-538" },
  { username: "ivan", name: "Iván Delgado", role: "conductor", pin: "1006", vehicle: "Sprinter de carga 1.5 t", plate: "MX-604-172" },
  { username: "paola", name: "Paola Cruz", role: "conductor", pin: "1007", vehicle: "Camión refrigerado 5 t", plate: "MX-480-356" },
  { username: "hector", name: "Héctor Zamora", role: "conductor", pin: "1008", vehicle: "Camión 3.5 t caja seca", plate: "MX-367-641" },
];

for (const r of roster) {
  await db.execute(
    sql`insert into users (id, username, name, role, pin_hash, plate, vehicle, active)
        values (gen_random_uuid(), ${r.username}, ${r.name}, ${r.role}, ${hashPin(r.pin, r.username)}, ${r.plate ?? null}, ${r.vehicle ?? null}, true)
        on conflict (username) do nothing`,
  );
}

await db.execute(sql`insert into settings (key, value) values ('country', 'MX') on conflict (key) do nothing`);

for (const [k, v] of Object.entries(DEFAULT_PARAMS)) {
  await db.execute(
    sql`insert into settings (key, value) values (${k}, ${String(v)}) on conflict (key) do nothing`,
  );
}

console.log("Seed completado: usuarios, PINs y parámetros del motor.");
process.exit(0);

import { boolean, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const shipments = pgTable("shipments", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull(),
  country: text("country").notNull().default("MX"),
  currency: text("currency").notNull().default("MXN"),
  phrase: text("phrase").notNull(),
  origin: text("origin").notNull(),
  originCompany: text("origin_company"),
  originAddress: text("origin_address"),
  destination: text("destination").notNull(),
  destinationCompany: text("destination_company"),
  destinationAddress: text("destination_address"),
  originCode: text("origin_code").notNull(),
  destCode: text("dest_code").notNull(),
  cargoLabel: text("cargo_label").notNull(),
  quantity: integer("quantity").notNull().default(4),
  unit: text("unit").notNull().default("pallets"),
  priority: text("priority").notNull().default("estandar"),
  refrigerated: boolean("refrigerated").notNull().default(false),
  vehicle: text("vehicle").notNull(),
  driver: text("driver").notNull(),
  plate: text("plate").notNull(),
  distanceKm: integer("distance_km").notNull().default(0),
  transitMin: integer("transit_min").notNull().default(0),
  costMxn: integer("cost_mxn").notNull().default(0),
  status: text("status").notNull().default("programado"),
  pickupAt: timestamp("pickup_at", { mode: "date" }).notNull(),
  deliveryAt: timestamp("delivery_at", { mode: "date" }).notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

export const scheduleSteps = pgTable("schedule_steps", {
  id: uuid("id").defaultRandom().primaryKey(),
  shipmentId: uuid("shipment_id")
    .notNull()
    .references(() => shipments.id, { onDelete: "cascade" }),
  orderIndex: integer("order_index").notNull(),
  title: text("title").notNull(),
  detail: text("detail").notNull(),
  location: text("location").notNull(),
  startsAt: timestamp("starts_at", { mode: "date" }).notNull(),
  durationMin: integer("duration_min").notNull().default(30),
  icon: text("icon").notNull().default("box"),
  status: text("status").notNull().default("pendiente"),
});

export const companies = pgTable("companies", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  cityCode: text("city_code").notNull(),
  country: text("country").notNull().default("MX"),
  contactName: text("contact_name"),
  contactPhone: text("contact_phone"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: text("username").notNull().unique(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  pinHash: text("pin_hash").notNull(),
  plate: text("plate"),
  vehicle: text("vehicle"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

export type ShipmentRecord = typeof shipments.$inferSelect;
export type ScheduleStepRecord = typeof scheduleSteps.$inferSelect;
export type UserRecord = typeof users.$inferSelect;
export type SessionRecord = typeof sessions.$inferSelect;
export type CompanyRecord = typeof companies.$inferSelect;

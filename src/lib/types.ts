export interface StepDTO {
  id: string;
  orderIndex: number;
  title: string;
  detail: string;
  location: string;
  startsAt: string;
  durationMin: number;
  icon: string;
  status: string;
}

export interface ShipmentItemDTO {
  id: string;
  orderIndex: number;
  label: string;
  quantity: number;
  unit: string;
  refrigerated: boolean;
  heavy: boolean;
}

export interface ShipmentDTO {
  id: string;
  code: string;
  country: string;
  currency: string;
  phrase: string;
  origin: string;
  originCompany: string | null;
  originAddress: string | null;
  originDistrict: string | null;
  destination: string;
  destinationCompany: string | null;
  destinationAddress: string | null;
  destinationDistrict: string | null;
  originCode: string;
  destCode: string;
  cargoLabel: string;
  quantity: number;
  unit: string;
  priority: string;
  refrigerated: boolean;
  vehicle: string;
  driver: string;
  plate: string;
  distanceKm: number;
  transitMin: number;
  costMxn: number;
  status: string;
  pickupAt: string;
  deliveryAt: string;
  createdAt: string;
  steps: StepDTO[];
  /** Líneas de carga; vacío en órdenes creadas antes del multi-material. */
  items: ShipmentItemDTO[];
}

export interface PlanResponse {
  shipment: ShipmentDTO;
  confidence: number;
  detected: string[];
}

export interface CompanyDTO {
  id: string;
  name: string;
  address: string;
  district: string;
  city: string;
  cityCode: string;
  country: string;
  contactName: string | null;
  contactPhone: string | null;
  active: boolean;
  createdAt: string;
}

export interface DriverDTO {
  driver: string;
  plate: string;
  vehicle: string;
  total: number;
  activas: number;
}

export interface SessionUserDTO {
  id: string;
  username: string;
  name: string;
  role: "admin" | "conductor";
}

export interface UserAdminDTO {
  id: string;
  username: string;
  name: string;
  role: string;
  plate: string | null;
  vehicle: string | null;
  active: boolean;
}

export interface SessionAdminDTO {
  token: string;
  name: string;
  role: string;
  createdAt: string;
  expiresAt: string;
}

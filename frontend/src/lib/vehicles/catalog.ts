/**
 * Catálogo Oficial de 12 Modelos de Vehículos Digitales del Perú (RutaLink V2)
 * Incluye capacidad real, distribución interactiva de asientos, carga en kg y categoría SVG.
 */

export interface VehicleSeatDef {
  id: string;
  label: string;
  type: 'driver' | 'passenger';
  status: 'occupied' | 'free';
  x: number;
  y: number;
}

export interface VehicleModelPreset {
  id: string;
  category: 'MOTOTAXI' | 'SEDAN' | 'STATION_WAGON' | 'SUV' | 'MINIVAN' | 'COMBI' | 'BUS';
  dbType: 'SEDAN' | 'SUV' | 'MINIVAN' | 'COMBI'; // Compatible con ENUM vehicle_type en PostgreSQL
  label: string;
  exampleModel: string;
  passengers: number;
  maxCargoKg: number;
  defaultRoofRack: boolean;
  useCase: string;
  buildSeats: () => VehicleSeatDef[];
}

function makeGridSeats(count: number, cols: number, startY = 28): VehicleSeatDef[] {
  const seats: VehicleSeatDef[] = [
    { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 12 },
  ];
  const stepY = Math.max(8, Math.floor((86 - startY) / Math.ceil(count / cols)));
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = Math.round(18 + (col * 64) / Math.max(1, cols - 1));
    const y = Math.min(90, startY + row * stepY);
    seats.push({
      id: `p${i + 1}`,
      label: `Asiento ${i + 1}`,
      type: 'passenger',
      status: 'free',
      x,
      y,
    });
  }
  return seats;
}

export const VEHICLE_MODELS_CATALOG: VehicleModelPreset[] = [
  {
    id: 'mototaxi_torito',
    category: 'MOTOTAXI',
    dbType: 'SEDAN',
    label: 'Mototaxi Torito (3p)',
    exampleModel: 'Bajaj Torito 4T',
    passengers: 3,
    maxCargoKg: 40,
    defaultRoofRack: false,
    useCase: 'Tránsito urbano rápido, mercados y cercado',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 50, y: 20 },
      { id: 'p1', label: 'Izquierda', type: 'passenger', status: 'free', x: 25, y: 72 },
      { id: 'p2', label: 'Centro', type: 'passenger', status: 'free', x: 50, y: 72 },
      { id: 'p3', label: 'Derecha', type: 'passenger', status: 'free', x: 75, y: 72 },
    ],
  },
  {
    id: 'mototaxi_carguera',
    category: 'MOTOTAXI',
    dbType: 'SEDAN',
    label: 'Motocarguera / Furgón (2p + Carga)',
    exampleModel: 'Wanxin / Zongshen 250cc',
    passengers: 2,
    maxCargoKg: 250,
    defaultRoofRack: true,
    useCase: 'Fletes urbanos, mercados y mudanzas ligeras',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 50, y: 20 },
      { id: 'p1', label: 'Acompañante 1', type: 'passenger', status: 'free', x: 32, y: 68 },
      { id: 'p2', label: 'Acompañante 2', type: 'passenger', status: 'free', x: 68, y: 68 },
    ],
  },
  {
    id: 'sedan_colectivo',
    category: 'SEDAN',
    dbType: 'SEDAN',
    label: 'Auto Sedán Colectivo (4p)',
    exampleModel: 'Toyota Yaris / Hyundai Accent',
    passengers: 4,
    maxCargoKg: 55,
    defaultRoofRack: false,
    useCase: 'Colectivos rápidos interdistritales y taxi urbano',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 24 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 24 },
      { id: 'p1', label: 'Atrás Izq', type: 'passenger', status: 'free', x: 20, y: 70 },
      { id: 'p2', label: 'Atrás Cen', type: 'passenger', status: 'free', x: 50, y: 70 },
      { id: 'p3', label: 'Atrás Der', type: 'passenger', status: 'free', x: 80, y: 70 },
    ],
  },
  {
    id: 'hatchback_urbano',
    category: 'SEDAN',
    dbType: 'SEDAN',
    label: 'Auto Compacto Urbano (4p)',
    exampleModel: 'Kia Picanto / Suzuki Swift',
    passengers: 4,
    maxCargoKg: 40,
    defaultRoofRack: false,
    useCase: 'Carreras ágiles dentro de la ciudad',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 24 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 24 },
      { id: 'p1', label: 'Atrás Izq', type: 'passenger', status: 'free', x: 22, y: 70 },
      { id: 'p2', label: 'Atrás Cen', type: 'passenger', status: 'free', x: 50, y: 70 },
      { id: 'p3', label: 'Atrás Der', type: 'passenger', status: 'free', x: 78, y: 70 },
    ],
  },
  {
    id: 'station_wagon_probox',
    category: 'STATION_WAGON',
    dbType: 'SEDAN',
    label: 'Station Wagon con Parrilla (4p)',
    exampleModel: 'Toyota Probox / Succeed',
    passengers: 4,
    maxCargoKg: 120,
    defaultRoofRack: true,
    useCase: 'Compras de mercado, carga rural y encomiendas',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 22 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 22 },
      { id: 'p1', label: 'Atrás Izq', type: 'passenger', status: 'free', x: 20, y: 62 },
      { id: 'p2', label: 'Atrás Cen', type: 'passenger', status: 'free', x: 50, y: 62 },
      { id: 'p3', label: 'Atrás Der', type: 'passenger', status: 'free', x: 80, y: 62 },
    ],
  },
  {
    id: 'suv_interdistrital',
    category: 'SUV',
    dbType: 'SUV',
    label: 'SUV Interdistrital (6p)',
    exampleModel: 'Toyota Rush / DFSK Glory',
    passengers: 6,
    maxCargoKg: 90,
    defaultRoofRack: true,
    useCase: 'Viajes cómodos entre distritos y provincias vecinas',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 18 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 18 },
      { id: 'p1', label: 'Fila 2 · Izq', type: 'passenger', status: 'free', x: 22, y: 48 },
      { id: 'p2', label: 'Fila 2 · Cen', type: 'passenger', status: 'free', x: 50, y: 48 },
      { id: 'p3', label: 'Fila 2 · Der', type: 'passenger', status: 'free', x: 78, y: 48 },
      { id: 'p4', label: 'Fila 3 · Izq', type: 'passenger', status: 'free', x: 32, y: 78 },
      { id: 'p5', label: 'Fila 3 · Der', type: 'passenger', status: 'free', x: 68, y: 78 },
    ],
  },
  {
    id: 'pickup_4x4_rural',
    category: 'SUV',
    dbType: 'SUV',
    label: 'Camioneta Pick-Up 4x4 (4p + Tolva)',
    exampleModel: 'Toyota Hilux / Nissan Frontier',
    passengers: 4,
    maxCargoKg: 600,
    defaultRoofRack: true,
    useCase: 'Rutas de valle, anexos agrícolas y trochas',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 20 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 20 },
      { id: 'p1', label: 'Cabina Izq', type: 'passenger', status: 'free', x: 22, y: 52 },
      { id: 'p2', label: 'Cabina Cen', type: 'passenger', status: 'free', x: 50, y: 52 },
      { id: 'p3', label: 'Cabina Der', type: 'passenger', status: 'free', x: 78, y: 52 },
    ],
  },
  {
    id: 'minivan_6p',
    category: 'MINIVAN',
    dbType: 'MINIVAN',
    label: 'Miniván Colectivo (6p)',
    exampleModel: 'Toyota Avanza / Suzuki Ertiga',
    passengers: 6,
    maxCargoKg: 95,
    defaultRoofRack: false,
    useCase: 'Servicio frecuente urbano y campus universitario',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 18 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 18 },
      { id: 'p1', label: 'Fila 2 · Izq', type: 'passenger', status: 'free', x: 25, y: 48 },
      { id: 'p2', label: 'Fila 2 · Der', type: 'passenger', status: 'free', x: 75, y: 48 },
      { id: 'p3', label: 'Fila 3 · Izq', type: 'passenger', status: 'free', x: 20, y: 78 },
      { id: 'p4', label: 'Fila 3 · Cen', type: 'passenger', status: 'free', x: 50, y: 78 },
      { id: 'p5', label: 'Fila 3 · Der', type: 'passenger', status: 'free', x: 80, y: 78 },
    ],
  },
  {
    id: 'minivan_turistica_8p',
    category: 'MINIVAN',
    dbType: 'MINIVAN',
    label: 'Miniván Ejecutiva / Familiar (8p)',
    exampleModel: 'Hyundai H1 / JAC Refine',
    passengers: 8,
    maxCargoKg: 140,
    defaultRoofRack: true,
    useCase: 'Traslados grupales, turismo y salidas interprovinciales',
    buildSeats: () => makeGridSeats(8, 3, 28),
  },
  {
    id: 'combi_14p',
    category: 'COMBI',
    dbType: 'COMBI',
    label: 'Combi Interdistrital (14p)',
    exampleModel: 'Toyota HiAce / Jinbei',
    passengers: 14,
    maxCargoKg: 180,
    defaultRoofRack: true,
    useCase: 'Líneas troncales interdistritales de alta frecuencia',
    buildSeats: () => makeGridSeats(14, 3, 24),
  },
  {
    id: 'custer_24p',
    category: 'BUS',
    dbType: 'COMBI',
    label: 'Cúster / Microbús (24p)',
    exampleModel: 'Toyota Coaster / Mitsubishi Rosa',
    passengers: 24,
    maxCargoKg: 250,
    defaultRoofRack: false,
    useCase: 'Corredores principales y transporte masivo provincial',
    buildSeats: () => makeGridSeats(24, 4, 22),
  },
  {
    id: 'bus_universitario_40p',
    category: 'BUS',
    dbType: 'COMBI',
    label: 'Bus Universitario / Provincial (40p)',
    exampleModel: 'Volkswagen / Mercedes-Benz Bus',
    passengers: 40,
    maxCargoKg: 500,
    defaultRoofRack: false,
    useCase: 'Traslado masivo estudiantil (UNAB) y rutas regionales',
    buildSeats: () => makeGridSeats(40, 4, 20),
  },
  {
    id: 'moto_lineal_1p',
    category: 'MOTOTAXI',
    dbType: 'SEDAN',
    label: 'Moto Lineal Urbana / Express (1p)',
    exampleModel: 'Honda CB125 / Bajaj Pulsar',
    passengers: 1,
    maxCargoKg: 25,
    defaultRoofRack: false,
    useCase: 'Mensajería urgente y traslado individual rápido',
    buildSeats: () => [
      { id: 'drv', label: 'Piloto', type: 'driver', status: 'occupied', x: 50, y: 26 },
      { id: 'p1', label: 'Pasajero', type: 'passenger', status: 'free', x: 50, y: 68 },
    ],
  },
  {
    id: 'auto_electrico_hibrido',
    category: 'SEDAN',
    dbType: 'SEDAN',
    label: 'Auto Eléctrico / Híbrido (4p)',
    exampleModel: 'BYD Dolphin / Toyota Corolla Hybrid',
    passengers: 4,
    maxCargoKg: 50,
    defaultRoofRack: false,
    useCase: 'Movilidad silenciosa eco-eficiente urbana',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 24 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 24 },
      { id: 'p1', label: 'Atrás Izq', type: 'passenger', status: 'free', x: 20, y: 70 },
      { id: 'p2', label: 'Atrás Cen', type: 'passenger', status: 'free', x: 50, y: 70 },
      { id: 'p3', label: 'Atrás Der', type: 'passenger', status: 'free', x: 80, y: 70 },
    ],
  },
  {
    id: 'van_escolar_12p',
    category: 'MINIVAN',
    dbType: 'MINIVAN',
    label: 'Movilidad Escolar / Universitaria (12p)',
    exampleModel: 'Hyundai Staria / Maxus V80',
    passengers: 12,
    maxCargoKg: 130,
    defaultRoofRack: false,
    useCase: 'Recojo programado de estudiantes con seguimiento seguro',
    buildSeats: () => makeGridSeats(12, 3, 24),
  },
  {
    id: 'sprinter_19p',
    category: 'COMBI',
    dbType: 'COMBI',
    label: 'Sprinter Interprovincial (19p)',
    exampleModel: 'Mercedes-Benz Sprinter 516',
    passengers: 19,
    maxCargoKg: 260,
    defaultRoofRack: false,
    useCase: 'Viajes rápidos interprovinciales (ej. Barranca–Huacho–Lima)',
    buildSeats: () => makeGridSeats(19, 3, 22),
  },
  {
    id: 'rural_sierra_10p',
    category: 'SUV',
    dbType: 'SUV',
    label: 'Rural 4x4 Valle y Sierra (10p)',
    exampleModel: 'Toyota Land Cruiser / Combi 4x4',
    passengers: 10,
    maxCargoKg: 350,
    defaultRoofRack: true,
    useCase: 'Anexos altos, valles y carreteras afirmadas',
    buildSeats: () => makeGridSeats(10, 3, 26),
  },
  {
    id: 'bus_panoramico_56p',
    category: 'BUS',
    dbType: 'COMBI',
    label: 'Bus Interprovincial 2 Pisos (56p)',
    exampleModel: 'Marcopolo Paradiso / Modasa',
    passengers: 56,
    maxCargoKg: 1200,
    defaultRoofRack: false,
    useCase: 'Transporte regional de larga distancia',
    buildSeats: () => makeGridSeats(40, 4, 20),
  },
];

export function getVehiclePresetById(id?: string): VehicleModelPreset {
  return VEHICLE_MODELS_CATALOG.find((v) => v.id === id) || VEHICLE_MODELS_CATALOG[2];
}

export interface CuratedPlace {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  keywords: string[];
  lat: number;
  lng: number;
  district: 'Barranca' | 'Supe' | 'Supe Puerto' | 'Pativilca' | 'Paramonga';
}

/**
 * Catálogo geográfico amplio de la Provincia de Barranca (UBIGEO 1502)
 * Cubre los 5 distritos: Barranca, Supe, Supe Puerto, Pativilca y Paramonga.
 */
export const BARRANCA_CURATED_PLACES: CuratedPlace[] = [
  // UNIVERSIDADES, COLEGIOS E INSTITUTOS
  { id: 'b_unab_cu', title: 'UNAB — Ciudad Universitaria', subtitle: 'Av. Toribio de Luzuriaga, Barranca', category: 'Universidad', keywords: ['unab', 'universidad', 'campus', 'ciudad universitaria', 'la florida'], lat: -10.7582, lng: -77.7468, district: 'Barranca' },
  { id: 'b_unab_florida', title: 'UNAB — Sede La Florida / Rectorado', subtitle: 'Urb. La Florida, Barranca', category: 'Universidad', keywords: ['unab', 'rectorado', 'florida', 'universidad'], lat: -10.7536, lng: -77.7564, district: 'Barranca' },
  { id: 'b_senati', title: 'SENATI Barranca', subtitle: 'Av. José Gálvez, Barranca', category: 'Instituto', keywords: ['senati', 'instituto', 'tecnico'], lat: -10.7478, lng: -77.7642, district: 'Barranca' },
  { id: 'b_iestp', title: 'IESTP Víctor Raúl Haya de la Torre', subtitle: 'Barranca', category: 'Instituto', keywords: ['instituto', 'iestp', 'victor raul', 'haya'], lat: -10.7445, lng: -77.7615, district: 'Barranca' },
  { id: 'b_col_vent', title: 'I.E. Ventura Ccalamaqui', subtitle: 'Av. Grau, Barranca', category: 'Colegio', keywords: ['colegio', 'escuela', 'ventura', 'ccalamaqui'], lat: -10.7524, lng: -77.7609, district: 'Barranca' },
  { id: 'b_col_gui', title: 'I.E. Guillermo E. Billinghurst', subtitle: 'Barranca', category: 'Colegio', keywords: ['colegio', 'escuela', 'billinghurst'], lat: -10.7495, lng: -77.7632, district: 'Barranca' },
  { id: 'b_col_supe', title: 'I.E. Francisco Vidal de Supe', subtitle: 'Supe Pueblo', category: 'Colegio', keywords: ['colegio', 'escuela', 'supe', 'vidal'], lat: -10.7972, lng: -77.7138, district: 'Supe' },

  // PLAZAS, PARQUES Y PUNTOS CENTRALES
  { id: 'b_plaza_barranca', title: 'Plaza de Armas de Barranca', subtitle: 'Centro de Barranca', category: 'Plaza', keywords: ['plaza', 'armas', 'centro', 'municipalidad', 'parque'], lat: -10.7506, lng: -77.7606, district: 'Barranca' },
  { id: 'b_plaza_supe', title: 'Plaza de Armas de Supe', subtitle: 'Supe Pueblo', category: 'Plaza', keywords: ['plaza', 'armas', 'supe', 'centro', 'parque'], lat: -10.7978, lng: -77.7130, district: 'Supe' },
  { id: 'b_plaza_psupe', title: 'Plaza de Armas de Supe Puerto', subtitle: 'Supe Puerto', category: 'Plaza', keywords: ['plaza', 'armas', 'puerto supe', 'supe puerto'], lat: -10.7975, lng: -77.7420, district: 'Supe Puerto' },
  { id: 'b_plaza_pativilca', title: 'Plaza de Armas de Pativilca', subtitle: 'Centro de Pativilca', category: 'Plaza', keywords: ['plaza', 'armas', 'pativilca', 'bolivar'], lat: -10.6956, lng: -77.7790, district: 'Pativilca' },
  { id: 'b_plaza_paramonga', title: 'Plaza de Armas de Paramonga', subtitle: 'Centro de Paramonga', category: 'Plaza', keywords: ['plaza', 'armas', 'paramonga', 'parque'], lat: -10.6745, lng: -77.8190, district: 'Paramonga' },
  { id: 'b_cristo', title: 'Cristo Redentor de Barranca (Mirador)', subtitle: 'Cerro Colorado, Barranca', category: 'Turismo', keywords: ['cristo', 'redentor', 'mirador', 'turismo', 'cerro'], lat: -10.7598, lng: -77.7634, district: 'Barranca' },

  // IGLESIAS Y PARROQUIAS
  { id: 'b_ig_san_ildefonso', title: 'Iglesia San Ildefonso (Parroquia Central)', subtitle: 'Plaza de Armas, Barranca', category: 'Iglesia', keywords: ['iglesia', 'parroquia', 'templo', 'san ildefonso', 'catolica', 'misa'], lat: -10.7502, lng: -77.7604, district: 'Barranca' },
  { id: 'b_ig_cristo_rey', title: 'Parroquia Cristo Rey', subtitle: 'Barranca', category: 'Iglesia', keywords: ['iglesia', 'parroquia', 'cristo rey', 'templo'], lat: -10.7458, lng: -77.7590, district: 'Barranca' },
  { id: 'b_ig_supe', title: 'Iglesia Santa María Magdalena de Supe', subtitle: 'Plaza de Armas, Supe', category: 'Iglesia', keywords: ['iglesia', 'parroquia', 'supe', 'santa maria'], lat: -10.7974, lng: -77.7127, district: 'Supe' },
  { id: 'b_ig_psupe', title: 'Parroquia San Pedro de Supe Puerto', subtitle: 'Supe Puerto', category: 'Iglesia', keywords: ['iglesia', 'parroquia', 'puerto supe', 'san pedro'], lat: -10.7969, lng: -77.7418, district: 'Supe Puerto' },
  { id: 'b_ig_pativilca', title: 'Iglesia San Jerónimo de Pativilca', subtitle: 'Plaza de Armas, Pativilca', category: 'Iglesia', keywords: ['iglesia', 'parroquia', 'pativilca', 'san jeronimo'], lat: -10.6952, lng: -77.7788, district: 'Pativilca' },
  { id: 'b_ig_paramonga', title: 'Parroquia Nuestra Señora de las Mercedes', subtitle: 'Paramonga', category: 'Iglesia', keywords: ['iglesia', 'parroquia', 'paramonga', 'mercedes'], lat: -10.6741, lng: -77.8186, district: 'Paramonga' },

  // HOSPITALES, CLÍNICAS Y POSTAS
  { id: 'b_hosp_barranca', title: 'Hospital de Barranca (MINSA)', subtitle: 'Av. Nicolás de Piérola 210, Barranca', category: 'Hospital', keywords: ['hospital', 'minsa', 'emergencia', 'salud', 'clinica'], lat: -10.7484, lng: -77.7618, district: 'Barranca' },
  { id: 'b_essalud_b', title: 'EsSalud — Centro Médico Barranca', subtitle: 'Av. José Gálvez, Barranca', category: 'Hospital', keywords: ['essalud', 'seguro', 'clinica', 'hospital', 'medico'], lat: -10.7529, lng: -77.7587, district: 'Barranca' },
  { id: 'b_hosp_supe', title: 'Hospital de Supe "Laura Esther Rodríguez Dulanto"', subtitle: 'Supe Pueblo', category: 'Hospital', keywords: ['hospital', 'supe', 'laura esther', 'salud'], lat: -10.7962, lng: -77.7155, district: 'Supe' },
  { id: 'b_cs_paramonga', title: 'Centro de Salud Paramonga', subtitle: 'Paramonga', category: 'Hospital', keywords: ['posta', 'centro de salud', 'hospital', 'paramonga'], lat: -10.6758, lng: -77.8172, district: 'Paramonga' },
  { id: 'b_cs_pativilca', title: 'Centro de Salud Pativilca', subtitle: 'Pativilca', category: 'Hospital', keywords: ['posta', 'centro de salud', 'hospital', 'pativilca'], lat: -10.6968, lng: -77.7780, district: 'Pativilca' },

  // MERCADOS, BANCOS Y COMISARÍAS
  { id: 'b_merc_modelo', title: 'Mercado Modelo de Barranca', subtitle: 'Jr. Lima / Av. Grau, Barranca', category: 'Mercado', keywords: ['mercado', 'modelo', 'abastos', 'compras', 'feria'], lat: -10.7518, lng: -77.7621, district: 'Barranca' },
  { id: 'b_merc_supe', title: 'Mercado Municipal de Supe', subtitle: 'Supe Pueblo', category: 'Mercado', keywords: ['mercado', 'supe', 'abastos'], lat: -10.7985, lng: -77.7124, district: 'Supe' },
  { id: 'b_merc_paramonga', title: 'Mercado de Paramonga', subtitle: 'Paramonga', category: 'Mercado', keywords: ['mercado', 'paramonga', 'abastos'], lat: -10.6761, lng: -77.8199, district: 'Paramonga' },
  { id: 'b_merc_pativilca', title: 'Mercado de Pativilca', subtitle: 'Pativilca', category: 'Mercado', keywords: ['mercado', 'pativilca', 'abastos'], lat: -10.6962, lng: -77.7798, district: 'Pativilca' },
  { id: 'b_bcp', title: 'Banco de Crédito del Perú (BCP) Barranca', subtitle: 'Jr. Lima, Barranca', category: 'Banco', keywords: ['banco', 'bcp', 'cajero', 'agente'], lat: -10.7509, lng: -77.7611, district: 'Barranca' },
  { id: 'b_bn', title: 'Banco de la Nación — Barranca', subtitle: 'Jr. Gálvez, Barranca', category: 'Banco', keywords: ['banco', 'nacion', 'bn', 'cajero'], lat: -10.7512, lng: -77.7602, district: 'Barranca' },
  { id: 'b_interbank', title: 'Interbank Barranca', subtitle: 'Centro de Barranca', category: 'Banco', keywords: ['banco', 'interbank', 'cajero'], lat: -10.7504, lng: -77.7616, district: 'Barranca' },
  { id: 'b_comisaria_b', title: 'Comisaría PNP Barranca', subtitle: 'Centro de Barranca', category: 'Seguridad', keywords: ['comisaria', 'policia', 'pnp', 'seguridad'], lat: -10.7501, lng: -77.7626, district: 'Barranca' },

  // AVENIDAS, JIRONES Y TERMINALES PRINCIPALES
  { id: 'b_av_galvez', title: 'Avenida José Gálvez', subtitle: 'Eje comercial central, Barranca', category: 'Avenida', keywords: ['avenida', 'av', 'jose galvez', 'galvez', 'calle'], lat: -10.7535, lng: -77.7582, district: 'Barranca' },
  { id: 'b_av_grau', title: 'Avenida Miguel Grau', subtitle: 'Centro urbano, Barranca', category: 'Avenida', keywords: ['avenida', 'av', 'grau', 'miguel grau'], lat: -10.7516, lng: -77.7610, district: 'Barranca' },
  { id: 'b_av_castilla', title: 'Jirón Ramón Castilla', subtitle: 'Antigua Panamericana Norte, Barranca', category: 'Avenida', keywords: ['jiron', 'jr', 'ramon castilla', 'castilla', 'avenida'], lat: -10.7422, lng: -77.7668, district: 'Barranca' },
  { id: 'b_av_ugarte', title: 'Avenida Alfonso Ugarte', subtitle: 'Barranca', category: 'Avenida', keywords: ['avenida', 'av', 'alfonso ugarte', 'ugarte'], lat: -10.7465, lng: -77.7568, district: 'Barranca' },
  { id: 'b_ov_barranca', title: 'Óvalo de Barranca (Panamericana Norte)', subtitle: 'Ingreso principal PE-1N, Barranca', category: 'Terminal', keywords: ['ovalo', 'panamericana', 'paradero', 'terminal', 'buses'], lat: -10.7438, lng: -77.7545, district: 'Barranca' },
  { id: 'b_term_b', title: 'Terminal Terrestre de Barranca', subtitle: 'Panamericana Norte, Barranca', category: 'Terminal', keywords: ['terminal', 'buses', 'interprovincial', 'paradero'], lat: -10.7462, lng: -77.7532, district: 'Barranca' },
  { id: 'b_desvio_pat', title: 'Desvío Pativilca — Carretera a Huaraz (PE-16)', subtitle: 'Pativilca', category: 'Terminal', keywords: ['desvio', 'pativilca', 'huaraz', 'pe-16', 'paradero'], lat: -10.6935, lng: -77.7775, district: 'Pativilca' },

  // RESTAURANTES, CEVICHERÍAS, PANADERÍAS Y LUGARES CAMPESTRES
  { id: 'b_rest_tato', title: 'Restaurante El Tato (Barranca)', subtitle: 'Zona céntrica, Barranca', category: 'Restaurante', keywords: ['restaurante', 'comida', 'tato', 'cevicheria', 'almuerzo'], lat: -10.7515, lng: -77.7634, district: 'Barranca' },
  { id: 'b_rest_chorrillos', title: 'Corredor Gastronómico Playa Chorrillos', subtitle: 'Circuito de Playas, Barranca', category: 'Restaurante', keywords: ['restaurante', 'cevicheria', 'playa', 'chorrillos', 'mariscos', 'comida'], lat: -10.7568, lng: -77.7662, district: 'Barranca' },
  { id: 'b_camp_palomar', title: 'Recreo Campestre El Palomar / Valle Barranca', subtitle: 'Carretera al valle, Barranca', category: 'Campestre', keywords: ['campestre', 'recreo', 'restaurante', 'piscina', 'campo', 'palomar'], lat: -10.7405, lng: -77.7412, district: 'Barranca' },
  { id: 'b_camp_pativilca', title: 'Zona de Recreos Campestres de Pativilca', subtitle: 'Valle de Pativilca', category: 'Campestre', keywords: ['campestre', 'recreo', 'restaurante', 'pativilca', 'piscina', 'campo'], lat: -10.6922, lng: -77.7690, district: 'Pativilca' },
  { id: 'b_camp_supe', title: 'Recreos Campestres del Valle de Supe', subtitle: 'Ruta a Caral, Supe', category: 'Campestre', keywords: ['campestre', 'recreo', 'restaurante', 'supe', 'valle', 'campo'], lat: -10.7995, lng: -77.6945, district: 'Supe' },
  { id: 'b_pan_centro', title: 'Panaderías y Pastelerías del Centro de Barranca', subtitle: 'Jr. Lima / Jr. Gálvez, Barranca', category: 'Panadería', keywords: ['panaderia', 'pasteleria', 'pan', 'cafe', 'desayuno'], lat: -10.7508, lng: -77.7614, district: 'Barranca' },
  { id: 'b_pan_supe', title: 'Panadería Tradicional de Supe Pueblo', subtitle: 'Cerca a Plaza de Supe', category: 'Panadería', keywords: ['panaderia', 'pan', 'pasteleria', 'supe'], lat: -10.7980, lng: -77.7134, district: 'Supe' },
  { id: 'b_pan_paramonga', title: 'Panadería Central de Paramonga', subtitle: 'Av. Ferrocarril, Paramonga', category: 'Panadería', keywords: ['panaderia', 'pan', 'pasteleria', 'paramonga'], lat: -10.6750, lng: -77.8195, district: 'Paramonga' },

  // PLAYAS Y TURISMO ARQUEOLÓGICO DE TODA LA PROVINCIA
  { id: 'b_playa_colorado', title: 'Playa Colorado', subtitle: 'Circuito de Playas, Barranca', category: 'Playa', keywords: ['playa', 'colorado', 'mar', 'turismo'], lat: -10.7615, lng: -77.7628, district: 'Barranca' },
  { id: 'b_playa_miraflores', title: 'Playa Miraflores', subtitle: 'Circuito de Playas, Barranca', category: 'Playa', keywords: ['playa', 'miraflores', 'mar', 'balneario'], lat: -10.7535, lng: -77.7678, district: 'Barranca' },
  { id: 'b_playa_faraon', title: 'Playa La Isla del Faraón', subtitle: 'Supe Puerto', category: 'Playa', keywords: ['playa', 'isla', 'faraon', 'puerto supe', 'turismo'], lat: -10.8058, lng: -77.7475, district: 'Supe Puerto' },
  { id: 'b_caral', title: 'Ciudad Sagrada de Caral (Patrimonio Mundial)', subtitle: 'Valle de Supe, Provincia de Barranca', category: 'Turismo', keywords: ['caral', 'ciudad sagrada', 'arqueologia', 'turismo', 'supe'], lat: -10.8927, lng: -77.5205, district: 'Supe' },
  { id: 'b_aspero', title: 'Sitio Arqueológico Áspero', subtitle: 'Supe Puerto', category: 'Turismo', keywords: ['aspero', 'arqueologia', 'turismo', 'supe puerto'], lat: -10.8152, lng: -77.7418, district: 'Supe Puerto' },
  { id: 'b_fortaleza', title: 'Fortaleza de Paramonga', subtitle: 'Paramonga, Provincia de Barranca', category: 'Turismo', keywords: ['fortaleza', 'paramonga', 'arqueologia', 'turismo', 'ruinas'], lat: -10.6533, lng: -77.8414, district: 'Paramonga' },
  { id: 'b_museo_bolivar', title: 'Museo Bolivariano de Pativilca', subtitle: 'Pativilca', category: 'Turismo', keywords: ['museo', 'bolivar', 'bolivariano', 'pativilca', 'turismo'], lat: -10.6959, lng: -77.7793, district: 'Pativilca' },
];

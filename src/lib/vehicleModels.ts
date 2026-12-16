// Ekstraksi nama model kendaraan dari deskripsi part otomotif (After Market / OEM)

interface VehicleRule {
  model: string;
  patterns: RegExp[];
}

const VEHICLE_RULES: VehicleRule[] = [
  // Toyota
  { model: 'Toyota Avanza', patterns: [/\bAVANZA\b/i, /\bAVZ\b/i] },
  { model: 'Toyota Veloz', patterns: [/\bVELOZ\b/i] },
  { model: 'Toyota Innova', patterns: [/\bINNOVA\b/i, /\bINOVA\b/i, /\bREBORN\b/i, /\bZENIX\b/i] },
  { model: 'Toyota Kijang', patterns: [/\bKIJANG\b/i, /\bLGX\b/i, /\bKAPSUL\b/i] },
  { model: 'Toyota Fortuner', patterns: [/\bFORTUNER\b/i, /\bVRZ\b/i] },
  { model: 'Toyota Rush', patterns: [/\bRUSH\b/i] },
  { model: 'Toyota Yaris', patterns: [/\bYARIS\b/i] },
  { model: 'Toyota Vios', patterns: [/\bVIOS\b/i, /\bLIMO\b/i] },
  { model: 'Toyota Camry', patterns: [/\bCAMRY\b/i] },
  { model: 'Toyota Corolla / Altis', patterns: [/\bCOROLLA\b/i, /\bALTIS\b/i] },
  { model: 'Toyota Calya', patterns: [/\bCALYA\b/i] },
  { model: 'Toyota Agya', patterns: [/\bAGYA\b/i] },
  { model: 'Toyota Raize', patterns: [/\bRAIZE\b/i] },
  { model: 'Toyota Sienta', patterns: [/\bSIENTA\b/i] },
  { model: 'Toyota Alphard / Vellfire', patterns: [/\bALPHARD\b/i, /\bVELLFIRE\b/i] },
  { model: 'Toyota Hilux', patterns: [/\bHILUX\b/i] },
  { model: 'Toyota Hiace', patterns: [/\bHIACE\b/i] },
  { model: 'Toyota Etios', patterns: [/\bETIOS\b/i] },
  { model: 'Toyota Soluna', patterns: [/\bSOLUNA\b/i] },
  { model: 'Toyota Harrier', patterns: [/\bHARRIER\b/i] },

  // Daihatsu
  { model: 'Daihatsu Xenia', patterns: [/\bXENIA\b/i, /\bXEN\b/i] },
  { model: 'Daihatsu Terios', patterns: [/\bTERIOS\b/i] },
  { model: 'Daihatsu Sigra', patterns: [/\bSIGRA\b/i] },
  { model: 'Daihatsu Ayla', patterns: [/\bAYLA\b/i] },
  { model: 'Daihatsu Gran Max', patterns: [/\bGRAN\s*MAX\b/i, /\bGRANMAX\b/i, /\bGMX\b/i] },
  { model: 'Daihatsu Luxio', patterns: [/\bLUXIO\b/i] },
  { model: 'Daihatsu Sirion', patterns: [/\bSIRION\b/i] },
  { model: 'Daihatsu Rocky', patterns: [/\bROCKY\b/i] },
  { model: 'Daihatsu Taruna', patterns: [/\bTARUNA\b/i] },
  { model: 'Daihatsu Zebra / Espass', patterns: [/\bZEBRA\b/i, /\bESPASS?\b/i] },

  // Honda
  { model: 'Honda Brio', patterns: [/\bBRIO\b/i] },
  { model: 'Honda Mobilio', patterns: [/\bMOBILIO\b/i] },
  { model: 'Honda BR-V', patterns: [/\bBR-?V\b/i] },
  { model: 'Honda HR-V', patterns: [/\bHR-?V\b/i] },
  { model: 'Honda CR-V', patterns: [/\bCR-?V\b/i] },
  { model: 'Honda WR-V', patterns: [/\bWR-?V\b/i] },
  { model: 'Honda Jazz', patterns: [/\bJAZZ\b/i] },
  { model: 'Honda City', patterns: [/\bCITY\b/i] },
  { model: 'Honda Civic', patterns: [/\bCIVIC\b/i] },
  { model: 'Honda Accord', patterns: [/\bACCORD\b/i] },
  { model: 'Honda Freed', patterns: [/\bFREED\b/i] },
  { model: 'Honda Odyssey', patterns: [/\bODYSSEY\b/i] },
  { model: 'Honda Stream', patterns: [/\bSTREAM\b/i] },

  // Suzuki
  { model: 'Suzuki Ertiga', patterns: [/\bERTIGA\b/i, /\bERT\b/i] },
  { model: 'Suzuki XL7', patterns: [/\bXL-?7\b/i] },
  { model: 'Suzuki Ignis', patterns: [/\bIGNIS\b/i] },
  { model: 'Suzuki Baleno', patterns: [/\bBALENO\b/i] },
  { model: 'Suzuki Swift', patterns: [/\bSWIFT\b/i] },
  { model: 'Suzuki Karimun', patterns: [/\bKARIMUN\b/i, /\bWAGON\s*R\b/i] },
  { model: 'Suzuki SX4 / S-Cross', patterns: [/\bSX-?4\b/i, /\bS-?CROSS\b/i] },
  { model: 'Suzuki APV', patterns: [/\bAPV\b/i] },
  { model: 'Suzuki Carry / Futura', patterns: [/\bCARRY\b/i, /\bFUTURA\b/i] },
  { model: 'Suzuki Escudo / Vitara', patterns: [/\bESCUDO\b/i, /\bVITARA\b/i] },
  { model: 'Suzuki Splash', patterns: [/\bSPLASH\b/i] },
  { model: 'Suzuki Jimny / Katana', patterns: [/\bJIMNY\b/i, /\bKATANA\b/i] },

  // Mitsubishi
  { model: 'Mitsubishi Xpander', patterns: [/\b[EX]PANDER\b/i] },
  { model: 'Mitsubishi Pajero', patterns: [/\bPAJERO\b/i] },
  { model: 'Mitsubishi Outlander', patterns: [/\bOUTLANDER\b/i] },
  { model: 'Mitsubishi Mirage', patterns: [/\bMIRAGE\b/i] },
  { model: 'Mitsubishi Triton / Strada', patterns: [/\bTRITON\b/i, /\bSTRADA\b/i] },
  { model: 'Mitsubishi L300', patterns: [/\bL-?300\b/i] },
  { model: 'Mitsubishi Colt / T120SS', patterns: [/\bCOLT\b/i, /\bT120SS\b/i] },
  { model: 'Mitsubishi Kuda', patterns: [/\bKUDA\b/i] },

  // Nissan & Datsun
  { model: 'Nissan Livina', patterns: [/\bLIVINA\b/i] },
  { model: 'Nissan Serena', patterns: [/\bSERENA\b/i] },
  { model: 'Nissan X-Trail', patterns: [/\bX-?TRAIL\b/i] },
  { model: 'Nissan March', patterns: [/\bMARCH\b/i] },
  { model: 'Nissan Juke', patterns: [/\bJUKE\b/i] },
  { model: 'Nissan Evalia', patterns: [/\bEVALIA\b/i] },
  { model: 'Nissan Navara', patterns: [/\bNAVARA\b/i] },
  { model: 'Nissan Terrano', patterns: [/\bTERRANO\b/i] },
  { model: 'Datsun Go', patterns: [/\bDATSUN\b/i] },

  // Mazda
  { model: 'Mazda 2', patterns: [/\bMAZDA\s*2\b/i] },
  { model: 'Mazda 3', patterns: [/\bMAZDA\s*3\b/i] },
  { model: 'Mazda CX-5', patterns: [/\bCX-?5\b/i] },
  { model: 'Mazda CX-3', patterns: [/\bCX-?3\b/i] },
  { model: 'Mazda Biante', patterns: [/\bBIANTE\b/i] },

  // Wuling
  { model: 'Wuling Confero', patterns: [/\bCONFERO\b/i] },
  { model: 'Wuling Cortez', patterns: [/\bCORTEZ\b/i] },
  { model: 'Wuling Almaz', patterns: [/\bALMAZ\b/i] },
  { model: 'Wuling Formo', patterns: [/\bFORMO\b/i] },

  // Hyundai & Kia
  { model: 'Hyundai Creta', patterns: [/\bCRETA\b/i] },
  { model: 'Hyundai Stargazer', patterns: [/\bSTARGAZER\b/i] },
  { model: 'Hyundai Santa Fe', patterns: [/\bSANTA\s*FE\b/i] },
  { model: 'Hyundai Tucson', patterns: [/\bTUCSON\b/i] },
  { model: 'Hyundai Avega', patterns: [/\bAVEGA\b/i] },
  { model: 'Kia Picanto', patterns: [/\bPICANTO\b/i] },
  { model: 'Kia Rio', patterns: [/\bKIA\s+RIO\b/i, /\bRIO\b/i] },
  { model: 'Kia Carens', patterns: [/\bCARENS\b/i] },

  // Isuzu / Ford / Chevrolet
  { model: 'Isuzu Panther', patterns: [/\bPANTHER\b/i] },
  { model: 'Isuzu Elf', patterns: [/\bELF\b/i] },
  { model: 'Isuzu Mu-X', patterns: [/\bMU-?X\b/i] },
  { model: 'Isuzu Traga', patterns: [/\bTRAGA\b/i] },
  { model: 'Ford Fiesta', patterns: [/\bFIESTA\b/i] },
  { model: 'Ford EcoSport', patterns: [/\bECOSPORT\b/i] },
  { model: 'Ford Everest', patterns: [/\bEVEREST\b/i] },
  { model: 'Ford Ranger', patterns: [/\bRANGER\b/i] },
  { model: 'Chevrolet Captiva', patterns: [/\bCAPTIVA\b/i] },
  { model: 'Chevrolet Spin', patterns: [/\bSPIN\b/i] },
];

export function extractVehicleModels(partName: string): string[] {
  const text = (partName || '').trim();
  if (!text) return ['Lainnya / Universal'];

  const matched: string[] = [];
  for (const rule of VEHICLE_RULES) {
    if (rule.patterns.some((p) => p.test(text))) {
      matched.push(rule.model);
    }
  }

  return matched.length > 0 ? matched : ['Lainnya / Universal'];
}

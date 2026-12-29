const gstStateCodes: Record<string, string> = {
  "01": "Jammu & Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman & Diu",
  "26": "Dadra & Nagar Haveli",
  "27": "Maharashtra",
  "28": "Andhra Pradesh",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman & Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh (New)",
  "38": "Ladakh",
};

interface GSTValidationResult {
  isValid: boolean;
  state: string | null;
  pan: string | null;
  errors: string[];
}

function validateGST(gst: string): GSTValidationResult {
  const result: GSTValidationResult = {
    isValid: false,
    state: null,
    pan: null,
    errors: [],
  };

  if (!gst) {
    return result;
  }

  const upperGST = gst.toUpperCase().trim();

  // Check length
  if (upperGST.length !== 15) {
    result.errors.push("GST number must be exactly 15 characters");
    return result;
  }

  // GST format: 22AAAAA0000A1Z5
  // First 2: State code (01-38)
  // Next 10: PAN number (AAAAA0000A)
  // 13th: Entity number (1-9 or A-Z)
  // 14th: Z by default
  // 15th: Checksum (alphanumeric)

  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

  if (!gstRegex.test(upperGST)) {
    result.errors.push("Invalid GST format");
    return result;
  }

  // Validate state code
  const stateCode = upperGST.substring(0, 2);
  const stateName = gstStateCodes[stateCode];

  if (!stateName) {
    result.errors.push("Invalid state code");
    return result;
  }

  result.state = stateName;
  result.pan = upperGST.substring(2, 12);
  result.isValid = true;

  return result;
}


export { validateGST, gstStateCodes };
export type { GSTValidationResult };

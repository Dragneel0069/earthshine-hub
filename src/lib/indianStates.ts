interface StateEmissionData {
  name: string;
  code: string;
  emissionFactor: number;
}

const indianStates: StateEmissionData[] = [
  { name: "Andhra Pradesh", code: "AP", emissionFactor: 0.79 },
  { name: "Arunachal Pradesh", code: "AR", emissionFactor: 0.42 },
  { name: "Assam", code: "AS", emissionFactor: 0.68 },
  { name: "Bihar", code: "BR", emissionFactor: 0.82 },
  { name: "Chhattisgarh", code: "CG", emissionFactor: 0.96 },
  { name: "Delhi", code: "DL", emissionFactor: 0.71 },
  { name: "Goa", code: "GA", emissionFactor: 0.64 },
  { name: "Gujarat", code: "GJ", emissionFactor: 0.78 },
  { name: "Haryana", code: "HR", emissionFactor: 0.77 },
  { name: "Himachal Pradesh", code: "HP", emissionFactor: 0.32 },
  { name: "Jharkhand", code: "JH", emissionFactor: 0.91 },
  { name: "Karnataka", code: "KA", emissionFactor: 0.58 },
  { name: "Kerala", code: "KL", emissionFactor: 0.47 },
  { name: "Madhya Pradesh", code: "MP", emissionFactor: 0.84 },
  { name: "Maharashtra", code: "MH", emissionFactor: 0.72 },
  { name: "Manipur", code: "MN", emissionFactor: 0.45 },
  { name: "Meghalaya", code: "ML", emissionFactor: 0.52 },
  { name: "Mizoram", code: "MZ", emissionFactor: 0.38 },
  { name: "Nagaland", code: "NL", emissionFactor: 0.48 },
  { name: "Odisha", code: "OD", emissionFactor: 0.88 },
  { name: "Punjab", code: "PB", emissionFactor: 0.76 },
  { name: "Rajasthan", code: "RJ", emissionFactor: 0.81 },
  { name: "Sikkim", code: "SK", emissionFactor: 0.28 },
  { name: "Tamil Nadu", code: "TN", emissionFactor: 0.75 },
  { name: "Telangana", code: "TS", emissionFactor: 0.74 },
  { name: "Tripura", code: "TR", emissionFactor: 0.56 },
  { name: "Uttar Pradesh", code: "UP", emissionFactor: 0.79 },
  { name: "Uttarakhand", code: "UK", emissionFactor: 0.35 },
  { name: "West Bengal", code: "WB", emissionFactor: 0.83 },
];


export { indianStates };
export type { StateEmissionData };

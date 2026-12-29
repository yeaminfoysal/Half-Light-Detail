/** Sample content. Swap the business details, prices and ZIP codes here before handing the page to a real shop. */
export type SizeId = 'coupe' | 'sedan' | 'suv' | 'truck';
export type PackageId = 'wash' | 'interior' | 'ceramic';
export const sizes: SizeId[] = ['coupe', 'sedan', 'suv', 'truck'];
export const sizeNames: Record<SizeId, string> = { coupe: 'Coupe', sedan: 'Sedan', suv: 'SUV', truck: 'Truck' };

export const packages: Record<PackageId, { name: string; price: Record<SizeId, number>; hours: Record<SizeId, number> }> = {
  wash: { name: 'Wash and protect', price: { coupe: 200, sedan: 215, suv: 260, truck: 295 }, hours: { coupe: 3, sedan: 3, suv: 4, truck: 4 } },
  interior: { name: 'Interior detail', price: { coupe: 400, sedan: 430, suv: 510, truck: 540 }, hours: { coupe: 4, sedan: 5, suv: 6, truck: 6 } },
  ceramic: { name: 'Ceramic coating', price: { coupe: 900, sedan: 1050, suv: 1290, truck: 1450 }, hours: { coupe: 14, sedan: 16, suv: 20, truck: 22 } },
};
export const extras: Record<string, { name: string; price: number; hours: number }> = {
  pet: { name: 'Pet hair removal', price: 90, hours: 1 },
  lights: { name: 'Headlight restoration', price: 120, hours: 1 },
  engine: { name: 'Engine bay clean', price: 85, hours: 1 },
  wheels: { name: 'Wheels off, coated', price: 260, hours: 3 },
};

/** Miles east and north of the studio, what a driveway visit adds, and which side the map label sits on. */
export const towns: Record<string, { at: [number, number]; fee: number; label?: 'left' | 'above' }> = {
  Scottsdale: { at: [0, 0], fee: 0 },
  'Paradise Valley': { at: [-3.5, -5], fee: 0 },
  'Fountain Hills': { at: [4.4, 4.6], fee: 0, label: 'above' },
  Phoenix: { at: [-9, -9.4], fee: 35, label: 'left' },
  Tempe: { at: [-2.5, -13], fee: 35, label: 'left' },
  Mesa: { at: [3.6, -13], fee: 35 },
  'Cave Creek': { at: [-3, 13.6], fee: 35 },
  Glendale: { at: [-18.6, -3.2], fee: 60, label: 'left' },
  Gilbert: { at: [8.4, -17.4], fee: 60 },
  Chandler: { at: [1, -20], fee: 60, label: 'left' },
};
const zips: [number, number, string][] = [
  [85250, 85252, 'Scottsdale'], [85253, 85253, 'Paradise Valley'], [85254, 85262, 'Scottsdale'], [85266, 85266, 'Scottsdale'], [85268, 85268, 'Fountain Hills'],
  [85003, 85054, 'Phoenix'], [85281, 85288, 'Tempe'], [85201, 85215, 'Mesa'], [85331, 85331, 'Cave Creek'], [85301, 85310, 'Glendale'],
  [85233, 85234, 'Gilbert'], [85295, 85298, 'Gilbert'], [85224, 85226, 'Chandler'], [85248, 85249, 'Chandler'], [85286, 85286, 'Chandler'],
];
export const townFor = (zip: string) => zips.find(([from, to]) => +zip >= from && +zip <= to)?.[2];

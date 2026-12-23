import * as isoCodes from 'iso-3166';

export const allProvinces = isoCodes.iso31662;

/**
 * Returns the province name from its ISO code
 * @param province ISO code of the province
 * @returns province name
 */
export function getProvinceNameFromCode(province: string) {
  return allProvinces.find(item => item.code === province)?.name ?? province ?? '';
}

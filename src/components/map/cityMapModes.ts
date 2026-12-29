// まちづくり: データマップの種類
export type DataMapMode = 'none' | 'pop' | 'power' | 'pollution' | 'happy' | 'land' | 'rail';

export const DATA_MAP_ORDER: DataMapMode[] = ['none', 'pop', 'power', 'pollution', 'happy', 'land', 'rail'];

export const DATA_MAP_LABEL: Record<DataMapMode, string> = {
  none: 'ふつうの地図',
  pop: '人口',
  power: '電気',
  pollution: '公害',
  happy: '幸福度',
  land: '土地の値段',
  rail: '線路',
};



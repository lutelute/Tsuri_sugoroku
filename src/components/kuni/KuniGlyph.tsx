// くにづくりの操作の印（線画）。ほかの画面のアイコン（shared/Icon）と同じ太さで描く。
export type KuniGlyphName = 'dousa' | 'keys' | 'fish' | 'rod' | 'book' | 'tank' | 'undo' | 'moon' | 'sun' | 'view' | 'pick' | 'craft' | 'plan' | 'walk' | 'bird' | 'turn' | 'hand' | 'idea' | 'story' | 'helper' | 'lock' | 'arrow' | 'strong' | 'out' | 'who' | 'sea' | 'boat' | 'dive' | 'grow' | 'town' | 'link' | 'train' | 'cloud' | 'alert';

const D: Record<Exclude<KuniGlyphName, 'hand'>, React.ReactNode> = {
  dousa: <><circle cx="12" cy="12" r="9" /><path d="M10 8.200v7.600l6.200-3.800Z" fill="currentColor" /></>,
  keys: <><rect x="2.500" y="6" width="19" height="12" rx="2" /><path d="M6 9.500h.1M9 9.500h.1M12 9.500h.1M15 9.500h.1M18 9.500h.1M6 12.500h.1M18 12.500h.1M8.500 15h7" strokeWidth="2" /><path d="M9 12.500h6" /></>,
  fish: <><path d="M3.500 8v8l4-3.200c2.200 2.700 4.600 3.900 7 3.900 3 0 5.200-1.900 6.500-4.700-1.300-2.800-3.500-4.700-6.500-4.700-2.400 0-4.800 1.200-7 3.900Z" /><path d="M16.800 11v.1" strokeWidth="2.600" /></>,
  rod: <><path d="M4 20.500 17.500 3.500" /><path d="M17.500 3.500c2.500 3 2.500 7 2 10.500" strokeWidth="1.300" /><circle cx="19.300" cy="16" r="1.900" /><circle cx="8.700" cy="16.800" r="2.100" /></>,
  book: <><path d="M12 6.500C9.500 4.800 6.500 4.600 3.500 5.200v13c3-.600 6-.400 8.500 1.300 2.500-1.700 5.500-1.900 8.500-1.300v-13c-3-.600-6-.400-8.500 1.300Z" /><path d="M12 6.500v13" /></>,
  tank: <><path d="M3.500 6h17v13h-17Z" /><path d="M3.500 9.500c2-1.300 4 1.300 6 0s4 1.300 6 0 3.500.800 5 0" /><path d="M9 14.500c1.500-1.700 4-1.700 5.500 0-1.500 1.700-4 1.700-5.500 0Zm5.500 0 1.700-1.200v2.400Z" /></>,
  undo: <path d="M9 5 4.5 9.5 9 14M5 9.5h9a5 5 0 0 1 0 10h-3" />,
  moon: <path d="M19 14.5A8 8 0 1 1 10 4.6a6.4 6.4 0 0 0 9 9.9Z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" /></>,
  view: <><path d="M4 9V4.5h4.5M20 9V4.5h-4.5M4 15v4.5h4.5M20 15v4.5h-4.5" /><path d="M12 8.2 16 10.5v4L12 16.8 8 14.5v-4Z" /></>,
  pick: <><path d="M4.5 8.5C9 3.8 16 4 20 9" /><path d="M13.2 6.6 5.5 20" /></>,
  craft: <><path d="M4 9.5 12 6l8 3.5-8 3.5Z" /><path d="M4 9.5V16l8 3.5V13M20 9.5V16l-8 3.5" /><path d="M15.5 3.5v3M14 5h3" /></>,
  plan: <><path d="M4 5.5h16v13H4Z" /><path d="M7.5 15v-4L12 8l4.5 3v4Z M10.7 15v-2.5h2.6V15" /></>,
  walk: <><circle cx="13" cy="4.8" r="1.9" /><path d="M12.5 8.5 11 14l3 2.5V21M11 14l-3 6.5M12.3 9.5 8.5 11.5v3M12.8 9l3.2 3 2.5.3" /></>,
  bird: <path d="M3 9.5c3-1 5.5 0 7 3 1.5-3 5-5.5 11-5.5-2.5 2-3.5 4-5 6.5-1.5 2.6-4 4-7 4-1.5 0-3-.5-4-1.5 1.5 0 2.8-.4 3.5-1.2C6.5 13.5 5 11.5 3 9.5Z" />,
  lock: <><path d="M6 11h12v9H6Z" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></>,
  arrow: <path d="M4 12h14m-6-6.5L18.5 12 12 18.5" strokeWidth="3.2" />,
  idea: <><path d="M12 3a6.5 6.5 0 0 0-3.6 11.9c.7.5 1.1 1.2 1.1 2V18h5v-1.1c0-.8.4-1.5 1.1-2A6.5 6.5 0 0 0 12 3Z" fill="#f6d14a" stroke="#2a2118" /><path d="M9.8 20.5h4.4" stroke="#2a2118" /><path d="M10 10.5 12 12.5l2-2" stroke="#9a6f24" /></>,
  story: <><path d="M5 4.5h11.5a2 2 0 0 1 2 2V19a1.5 1.5 0 0 1-3 0v-1.5H6.5A1.5 1.5 0 0 0 5 19Z" /><path d="M8.5 8.5h6M8.5 12h6" /></>,
  helper: <><path d="M12 20s-7-4.2-7-9.4A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.6C19 15.8 12 20 12 20Z" /><path d="M12 5.5V3M9.5 6 8.5 4M14.5 6l1-2" /></>,
  strong: <><path d="M12 3.5 18.5 10H15v5H9v-5H5.5Z" /><path d="M9 18h6M9 20.8h6" /></>,
  out: <><path d="M13 4.5h6.5v15H13" /><path d="M14.5 12H4.5m3.8-4L4.3 12l4 4" /></>,
  who: <><circle cx="8.5" cy="8.5" r="3" /><path d="M3 19c.3-3.6 2.4-5.4 5.5-5.4S13.700 15.400 14 19" /><circle cx="16.500" cy="9.800" r="2.400" /><path d="M16.500 14.200c2.500 0 4.200 1.400 4.500 4.300" /></>,
  boat: <><path d="M3 15.500h18l-3 4.500H6Z" /><path d="M11.500 15.500V3.500M11.500 4.500l6.500 8h-6.500" /></>,
  dive: <><path d="M5.500 11a6.500 6.500 0 0 1 13 0v5h-13Z" /><circle cx="12" cy="11.500" r="3.200" /><path d="M4 16v3.500h16V16" /></>,
  sea: <><path d="M4 6.5 9 4.500l6 2 5-2v13l-5 2-6-2-5 2Z" /><path d="M9 4.500v13M15 6.500v13" /></>,
  grow: <><path d="M8 12a4 4 0 0 1 8 0 4 4 0 0 1-8 0Z" /><path d="M12 5.500V2.500m-2 1.700 2-1.700 2 1.700M12 18.500v3m-2-1.700 2 1.700 2-1.700M5.500 12h-3m1.700-2-1.700 2 1.700 2M18.500 12h3m-1.700-2 1.700 2-1.700 2" /></>,
  town: <><path d="M3 20V11l5-4 5 4v9Z" /><path d="M13 20V7h7v13M6.700 20v-4h2.600v4M16.500 10.500v.1M16.500 14v.1" /></>,
  link: <><path d="M2.500 15c5-7 14-7 19 0" /><path d="M2.500 15h19M7 15v-3M12 15V9.800M17 15v-3M5 15v3.500M19 15v3.500" /></>,
  train: <><path d="M4 16.500V8.500A4 4 0 0 1 8 4.500h5c4 0 7 5 7.500 12Z" /><path d="M4 11.500h12.500M8 8.200h4M2.500 19.500h19" /></>,
  cloud: <path d="M7 18.500a4.500 4.500 0 0 1-.500-9 6 6 0 0 1 11.500 1.300 3.900 3.900 0 0 1-.500 7.700Z" />,
  alert: <><path d="M12 3.500 21.500 20h-19Z" /><path d="M12 9.500v5M12 17.200v.1" /></>,
  turn: <path d="M19.5 8A8 8 0 1 0 20 13.5M20 4v4.5h-4.5" />,
};

export default function KuniGlyph({ name, size = 24 }: { name: KuniGlyphName; size?: number }) {
  if (name === 'hand') {
    return (
      <svg viewBox="0 0 44 44" width={size} height={size} aria-hidden="true">
        <path d="M17 6c0-3.6 5-3.6 5 0v13l1.5.2c.5-2.7 4.7-2.5 4.9.4l1.1.2c.7-2.2 4.4-1.9 4.5.6l.9.3c1-1.7 4.1-1.2 4.1 1.2V30c0 6.5-4 10.5-10.5 10.5-5.5 0-8-1.8-10.5-6L11.5 25c-1.9-3.2 2-5.8 4.2-3.2L17 23.5Z" fill="#fffaf0" stroke="#2a2118" strokeWidth="2" strokeLinejoin="round" />
        <path d="M23.5 19.5V25M29.5 20.3V25.5M34.9 21.5V26" stroke="#2a2118" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {D[name]}
    </svg>
  );
}

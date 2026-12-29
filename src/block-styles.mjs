import { font, rasterFont, textWidth, wrap } from './diagram-text.mjs';

const base = {
  font: 'noto-sans', background: '#FFFFFF', systemFill: '#F1F6FB', subsystemFill: '#F2F8F4',
  moduleFill: '#FFFFFF', textColor: '#182738', borderColor: '#78899B', lineColor: '#334155',
  lineWidth: 2.5, arrowLength: 9, arrowWidth: 8, systemBorderWidth: 1.45, moduleBorderWidth: 1.2,
  systemRadius: 9, moduleRadius: 6,
  systemText: {size: 17, weight: 700}, moduleText: {size: 16, weight: 700},
  connectionText: {size: 14, weight: 400}, legendText: {size: 14, weight: 400}
};

const overrides = {
  classic: {},
  compact: {
    font: 'roboto', systemFill: '#EFF3F8', subsystemFill: '#F3F6FA', borderColor: '#65788D',
    lineWidth: 1.8, arrowLength: 7, arrowWidth: 6, systemRadius: 5, moduleRadius: 4,
    systemText: {size: 15}, moduleText: {size: 14}, connectionText: {size: 12}, legendText: {size: 12},
    palette: ['#0056A2','#006B57','#952357','#834415','#594597','#3C6220']
  },
  publication: {
    systemFill: '#F4F4F4', subsystemFill: '#FAFAFA', borderColor: '#363636', textColor: '#111111',
    lineColor: '#111111', lineWidth: 1.6, arrowLength: 7, arrowWidth: 6,
    systemRadius: 0, moduleRadius: 0, monochrome: true, moduleText: {weight: 400},
    palette: ['#1D4E89','#146252','#7D2353','#8A4616','#563575','#405B1D']
  },
  blueprint: {
    font: 'plex-mono', background: '#F3F8FF', systemFill: '#E5F0FD', subsystemFill: '#ECF4FF',
    moduleFill: '#F8FBFF', borderColor: '#3E6593', textColor: '#143458', lineColor: '#214D80',
    lineWidth: 2.4, arrowLength: 10, arrowWidth: 8, systemRadius: 2, moduleRadius: 2,
    palette: ['#125394','#116658','#892B65','#814611','#563D93','#42611D']
  },
  daylight: {
    font: 'roboto', systemFill: '#E9F6F4', subsystemFill: '#EEF4FF', moduleFill: '#FBFEFD',
    borderColor: '#52796E', textColor: '#153A35', lineColor: '#245449',
    lineWidth: 2.2, arrowLength: 8, arrowWidth: 7, systemRadius: 15, moduleRadius: 10,
    palette: ['#126153','#205797','#922D59','#8C4A17','#563D92','#4A631C']
  },
  warm: {
    background: '#FFF9F0', systemFill: '#F9EDD9', subsystemFill: '#F6EEE5', moduleFill: '#FFFCF7',
    borderColor: '#8A6949', textColor: '#392A20', lineColor: '#62452C',
    lineWidth: 2.3, arrowLength: 9, arrowWidth: 7, systemRadius: 12, moduleRadius: 7,
    palette: ['#844413','#176357','#952746','#31528F','#5F3C83','#4E611D']
  },
  dark: {
    font: 'roboto', background: '#111923', systemFill: '#1D2A3B', subsystemFill: '#253447',
    moduleFill: '#28374B', borderColor: '#849AB5', textColor: '#F0F6FF', lineColor: '#CEDFF1',
    lineWidth: 2.6, arrowLength: 10, arrowWidth: 9,
    palette: ['#76C8FF','#6DE5BF','#FFA7CC','#FFC575','#C8ADFF','#C5E57F']
  },
  contrast: {
    systemFill: '#FFFFFF', subsystemFill: '#FAFAFA', borderColor: '#111827', textColor: '#0F172A',
    lineColor: '#182D48', lineWidth: 3.2, arrowLength: 12, arrowWidth: 10,
    systemBorderWidth: 2.3, moduleBorderWidth: 1.8, systemRadius: 4, moduleRadius: 4,
    systemText: {size: 19}, moduleText: {size: 17}, connectionText: {size: 15, weight: 700},
    palette: ['#003D8C','#005C42','#851441','#783B00','#48217C','#36530F']
  },
  presentation: {
    font: 'roboto', systemFill: '#EDF3FF', subsystemFill: '#F3ECFD', moduleFill: '#FFFFFF',
    borderColor: '#575F95', textColor: '#20264A', lineColor: '#454B85',
    lineWidth: 3, arrowLength: 12, arrowWidth: 10, systemRadius: 18, moduleRadius: 12,
    systemText: {size: 23}, moduleText: {size: 19}, connectionText: {size: 16}, legendText: {size: 16},
    palette: ['#224BAA','#00675A','#95265A','#894811','#563594','#466523']
  }
};

export const styleNames = Object.keys(overrides);
const roles = ['systemText','moduleText','connectionText','legendText'];
const families = { roboto: 'Roboto', 'plex-mono': 'IBM Plex Mono' };

export function resolveBlockStyle(name = 'classic', visual = {}, mode) {
  const preset = overrides[name];
  const style = {...base,...preset,...visual};
  for (const role of roles) style[role] = {...base[role],...preset[role],...visual[role]};
  const monochrome = (mode ?? (style.monochrome ? 'print' : 'color')) === 'print';
  if (monochrome) {
    Object.assign(style,{
      background: '#FFFFFF', systemFill: '#FFFFFF', subsystemFill: '#FFFFFF', moduleFill: '#FFFFFF',
      textColor: '#182738', borderColor: visual.borderColor ?? (name === 'classic' ? base.borderColor : '#3F4B5B'),
      lineColor: visual.lineColor ?? '#334155'
    });
  }
  const family = families[style.font];
  const fixedWidth = style.font === 'plex-mono';
  return {...style,monochrome,
    svgFont: family ? `${family}, ${font}` : font,
    pngFont: family ? `${family}, ${rasterFont}` : rasterFont,
    measure: (text,size) => textWidth(text,size,fixedWidth),
    wrap: (text,size,width) => wrap(text,size,width,fixedWidth)
  };
}

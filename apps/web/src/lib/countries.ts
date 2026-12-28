export interface Country {
  code: string;
  dial: string;
  name: string;
  flag: string;
}

export const DIAL_CODES: Country[] = [
  { code: 'EG', dial: '20', name: 'Egypt', flag: '🇪🇬' },
  { code: 'SA', dial: '966', name: 'Saudi Arabia', flag: '🇸🇦' },
  { code: 'AE', dial: '971', name: 'United Arab Emirates', flag: '🇦🇪' },
  { code: 'JO', dial: '962', name: 'Jordan', flag: '🇯🇴' },
  { code: 'MA', dial: '212', name: 'Morocco', flag: '🇲🇦' },
  { code: 'QA', dial: '974', name: 'Qatar', flag: '🇶🇦' },
  { code: 'KW', dial: '965', name: 'Kuwait', flag: '🇰🇼' },
  { code: 'BH', dial: '973', name: 'Bahrain', flag: '🇧🇭' },
  { code: 'OM', dial: '968', name: 'Oman', flag: '🇴🇲' },
  { code: 'IQ', dial: '964', name: 'Iraq', flag: '🇮🇶' },
  { code: 'LB', dial: '961', name: 'Lebanon', flag: '🇱🇧' },
  { code: 'TN', dial: '216', name: 'Tunisia', flag: '🇹🇳' },
  { code: 'DZ', dial: '213', name: 'Algeria', flag: '🇩🇿' },
  { code: 'LY', dial: '218', name: 'Libya', flag: '🇱🇾' },
  { code: 'SD', dial: '249', name: 'Sudan', flag: '🇸🇩' },
  { code: 'YE', dial: '967', name: 'Yemen', flag: '🇾🇪' },
  { code: 'PS', dial: '970', name: 'Palestine', flag: '🇵🇸' },
  { code: 'SY', dial: '963', name: 'Syria', flag: '🇸🇾' },
  { code: 'US', dial: '1', name: 'United States', flag: '🇺🇸' },
  { code: 'GB', dial: '44', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'IN', dial: '91', name: 'India', flag: '🇮🇳' },
  { code: 'PK', dial: '92', name: 'Pakistan', flag: '🇵🇰' },
  { code: 'BD', dial: '880', name: 'Bangladesh', flag: '🇧🇩' },
  { code: 'ID', dial: '62', name: 'Indonesia', flag: '🇮🇩' },
  { code: 'MY', dial: '60', name: 'Malaysia', flag: '🇲🇾' },
  { code: 'TR', dial: '90', name: 'Turkey', flag: '🇹🇷' },
  { code: 'DE', dial: '49', name: 'Germany', flag: '🇩🇪' },
  { code: 'FR', dial: '33', name: 'France', flag: '🇫🇷' },
  { code: 'ES', dial: '34', name: 'Spain', flag: '🇪🇸' },
  { code: 'CA', dial: '1', name: 'Canada', flag: '🇨🇦' },
  { code: 'NG', dial: '234', name: 'Nigeria', flag: '🇳🇬' },
  { code: 'ZA', dial: '27', name: 'South Africa', flag: '🇿🇦' },
  { code: 'PH', dial: '63', name: 'Philippines', flag: '🇵🇭' },
];

export const COUNTRIES = Object.keys({ Egypt: 1, 'Saudi Arabia': 1, 'United Arab Emirates': 1, Jordan: 1, Morocco: 1, Qatar: 1, Kuwait: 1, Bahrain: 1, Oman: 1, Iraq: 1, Lebanon: 1, Tunisia: 1, Algeria: 1, Libya: 1, Sudan: 1, Yemen: 1, Palestine: 1, Syria: 1, 'United Kingdom': 1, 'United States': 1, Canada: 1, Germany: 1, France: 1, Spain: 1, Italy: 1, Turkey: 1, India: 1, Pakistan: 1, Indonesia: 1, Malaysia: 1, 'South Africa': 1, Nigeria: 1, Kenya: 1, Brazil: 1, Mexico: 1, Australia: 1, Japan: 1, 'South Korea': 1, China: 1, Russia: 1, Ukraine: 1, Poland: 1, Netherlands: 1, Sweden: 1, Norway: 1, Bangladesh: 1, 'Sri Lanka': 1, Philippines: 1, Vietnam: 1, Thailand: 1, Singapore: 1, 'New Zealand': 1, Argentina: 1, Colombia: 1, Chile: 1, Peru: 1, Portugal: 1, Greece: 1, 'Czech Republic': 1, Romania: 1, Hungary: 1, Austria: 1, Switzerland: 1, Belgium: 1, Ireland: 1, Denmark: 1, Finland: 1, Other: 1 });

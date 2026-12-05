export type Person = {
  id: string; first: string; last: string; middle?: string; prefix?: string; nick?: string;
  gender?: 'm' | 'f' | 'x'; birth?: string; birthPlace?: string; death?: string; deathPlace?: string;
  job?: string; nationality?: string; bio?: string; tags?: string[];
  fatherId?: string; motherId?: string; partnerIds: string[]; exIds: string[];
  photo?: string; docs?: {id: string; name: string; type: string}[];
  residence?: string; sources?: {type: string; text: string}[]; events?: {date: string; title: string; place?: string}[];
  x?: number; y?: number; // handmatige positie (optioneel)
};
export type Tree = { people: Record<string, Person> };

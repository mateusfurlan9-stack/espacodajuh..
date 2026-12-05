const KEY='juh_private_bookings_v1';
export const validToken=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export const newBookingToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export function savedTokens(){try{const values=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(values)?[...new Set(values.filter(validToken))].slice(-100):[];}catch{return [];}}
export function rememberToken(token){if(!validToken(token))return false;try{localStorage.setItem(KEY,JSON.stringify([...new Set([...savedTokens(),token])].slice(-100)));return true;}catch{return false;}}
export function consultationURL(token){return location.origin+'/meus-agendamentos.html#'+token;}

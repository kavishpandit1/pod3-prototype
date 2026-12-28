// Which use cases the page shows. To hide UC2 and UC3 in a demo: ['uc1'].
const ON = ['uc1', 'uc2', 'uc3'];

// Or hide them for one link only: add ?show=uc1 (or ?show=uc1,uc3) to the address.
const q = (new URLSearchParams(globalThis.location?.search).get('show') || '').split(',').filter(id => ON.includes(id));
export const SHOW = q.length ? q : ON;

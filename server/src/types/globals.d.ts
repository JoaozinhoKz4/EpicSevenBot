// As regras do bot leem JSON de fontes externas (Fribbels, Samuh, E7GW...) sem esquema fixo.
// Com isso, Object.values/entries de um valor `any` continuam `any` (e não `unknown`).
interface ObjectConstructor {
  values(o: any): any[];
  entries(o: any): [string, any][];
}

/** The part of the order service that consumes the catalog and customer APIs (what the contracts protect). */
export class DependencyClient {
  constructor(private base: string, private priceField = 'price') {}
  async getProduct(path: string): Promise<{ id: number; price: number } | null> {
    const r = await fetch(this.base + path);
    if (r.status === 404) return null;
    const b: any = await r.json();
    if (typeof b[this.priceField] !== 'number') throw new Error('price must be a number');
    return { id: b.id, price: b[this.priceField] };
  }
  async getCustomer(path: string): Promise<{ id: number } | null> {
    const r = await fetch(this.base + path);
    if (r.status === 404) return null;
    const b: any = await r.json();
    if (!Number.isInteger(b.id)) throw new Error('customer id must be an integer');
    return { id: b.id };
  }
}

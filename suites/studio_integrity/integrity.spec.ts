// Post-hoc follow-up to the three observed supplementary survivors. Not part of either frozen suite.
import {test,expect} from '@playwright/test';
import {BASE,HDR} from '../../harness/env';
for(const key of ['price','stock'] as const){
 test(`[integrity] catalog retains submitted ${key}`,async({request})=>{
  const input={name:'Integrity probe',price:12.75,stock:7};const created=await request.post(`${BASE.catalog}/products`,{data:input,headers:HDR});expect(created.status()).toBe(201);const record=await created.json();const fetched=await request.get(`${BASE.catalog}/products/${record.id}`,{headers:HDR});expect(fetched.status()).toBe(200);expect((await fetched.json())[key]).toBe(input[key]);
 });
}
test('[integrity] customer retains submitted email',async({request})=>{const input={name:'Integrity probe',email:'integrity@example.test'};const created=await request.post(`${BASE.customer}/customers`,{data:input,headers:HDR});expect(created.status()).toBe(201);const record=await created.json();const fetched=await request.get(`${BASE.customer}/customers/${record.id}`,{headers:HDR});expect(fetched.status()).toBe(200);expect((await fetched.json()).email).toBe(input.email);});

// Predeclared supplementary mutation catalogue; original 30-fault catalogue is unchanged.
export const EXTRA_FAULTS = [
 ['X1-01','catalog','schema','Product id returned as a string'],
 ['X1-02','catalog','schema','Product stock returned as a string on item response'],
 ['X1-03','customer','schema','Customer name is null on list response'],
 ['X1-04','order','schema','Order quantity returned as a string'],
 ['X2-01','catalog','validation','Missing product name silently defaulted'],
 ['X2-02','catalog','validation','Missing price silently defaulted'],
 ['X2-03','catalog','validation','Missing stock silently defaulted'],
 ['X2-04','catalog','validation','Numeric name coerced to string'],
 ['X2-05','customer','validation','Missing email silently defaulted'],
 ['X2-06','customer','validation','Missing customer name silently defaulted'],
 ['X2-07','order','validation','Missing productId silently defaulted'],
 ['X2-08','order','validation','Missing quantity silently defaulted'],
 ['X3-01','catalog','business','Stored price increased by one after creation'],
 ['X3-02','catalog','business','Stored stock decreased by one after creation'],
 ['X3-03','customer','business','Created customer email overwritten'],
 ['X3-04','order','business','Order total adds a fixed unintended fee'],
 ['X3-05','order','business','Valid nonexistent product is replaced with product 1'],
 ['X4-01','order','resilience','Customer dependency outage answered with 502 rather than 503'],
 ['X4-02','order','resilience','Catalog timeout answered with 504 rather than 503'],
 ['X4-03','order','resilience','Customer timeout answered with 504 rather than 503']
].map(([id,service,cat,desc])=>({id,service,cat,desc,affects:[service],catalogue:'supplementary'}));

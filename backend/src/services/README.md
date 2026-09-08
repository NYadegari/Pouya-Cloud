# Backend services

Domain-oriented layout (avoid dumping every module at the root):

| Folder | Responsibility |
| --- | --- |
| `auth/` | OTP, sessions, guest merge, profile, SMS delivery |
| `staff/` | Roles, permissions, staff account lifecycle |
| `catalog/` | Product store, PDP serialization, catalog seed |
| `rag/` | Smart search, embeddings, vectors, recommendations |
| `orders/` | Order / custom-order status lifecycle |
| `alerts/` | Price / availability alerts |

Import example:

```js
import { ragSearch } from "../services/rag/ragSearch.js";
import { ensureCatalogSeed } from "../services/catalog/seed.js";
```

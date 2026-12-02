# @konstantinbozukov/edge-signals-langchain

```typescript
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import {
  createSafeFetch,
  createTokenVerdictToolWithFetch,
} from "@konstantinbozukov/edge-signals-langchain";

// x402 v2: retry with PAYMENT-SIGNATURE (v1 used X-PAYMENT). Use a safe base fetch (no redirects).
const paidFetch = wrapFetchWithPayment(createSafeFetch(fetch), x402Client(/* wallet */));
const tool = createTokenVerdictToolWithFetch(createSafeFetch(paidFetch));
```

`npm run build && npm test`
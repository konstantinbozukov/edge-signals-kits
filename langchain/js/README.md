# @konstantinbozukov/edge-signals-langchain

```typescript
import { privateKeyToAccount } from "viem/accounts";
import { generatePrivateKey } from "viem/accounts";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import {
  createSafeFetch,
  createTokenVerdictToolWithFetch,
} from "@konstantinbozukov/edge-signals-langchain";

// x402 v2: retry with PAYMENT-SIGNATURE (v1 used X-PAYMENT). Use a safe base fetch (no redirects).
const privateKey = process.env.X402_PAYER_PRIVATE_KEY ?? generatePrivateKey();
const x402 = registerExactEvmScheme(new x402Client(), {
  signer: privateKeyToAccount(privateKey),
});
const paidFetch = wrapFetchWithPayment(createSafeFetch(fetch), x402);
const tool = createTokenVerdictToolWithFetch(createSafeFetch(paidFetch));
```

`npm run build && npm test`
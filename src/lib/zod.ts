import { z } from "zod";

// By default Zod tries to build code from text, to go faster. Our content security policy forbids that, and a browser
// reports the attempt as an error even though Zod carries on without it.
z.config({ jitless: true });

export { z };

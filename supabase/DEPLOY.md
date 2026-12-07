# Deploy the [invite-only] ElectroPro release

This branch prepares an invitation-only release. The live public release requires a separate production cutover.

1. Use a Supabase project dedicated to ElectroPro. Apply both SQL migrations in order. The constraint trigger rejects creation of an Auth user unless the trusted Auth admin API tagged the user for ElectroPro. If you have access to the hosted Auth configuration, turn off **Allow new users to sign up** and **Allow anonymous sign-ins** as an additional safeguard. Keep email/password sign-in enabled.
2. Deploy electropro-access using its bundled handler. The default origin is https://yehonatanlevi636.github.io. Use ELECTROPRO_ORIGIN to override that origin for a different host. Keep reserved Supabase service credentials solely in the function environment.
3. Bootstrap the owner only if an owner does not exist. Generate a 32-byte cryptographically random code encoded as lowercase hexadecimal, and store its SHA-256 hex digest, the confirmed owner's email and a near-term expiration in public.electropro_setup using privileged SQL. Invoke electropro-access with action initialize-owner and the plaintext code over HTTPS. Hand the temporary credential to the owner privately. The database consumes the setup code before returning a credential. Regular administrator operations can create ordinary members only.
4. Install the pinned build tools using npm ci. Set ELECTROPRO_SUPABASE_URL to the hosted service URL, ELECTROPRO_SUPABASE_PUBLIC_KEY to its publishable key and ELECTROPRO_RELEASE to a unique release identifier. Run npm test and npm run build. The output without configuration intentionally stays locked.
5. Insert or update the textual contents of dist/private/workspace.js in public.electropro_releases under id current using privileged SQL. Verify anonymous access is denied and the row becomes visible only after authentication and completion of the password step. Publish only dist/public at the existing Pages URL. Keep the public site available until this cutover passes owner validation. Never publish the private bundle, admin secrets or production data in the public web root.
6. Before cutting over, verify the owner can sign in; a normal member cannot create another account; unauthorized requests cannot download the calculation workspace; the first-time member must change the temporary password; disabling an account denies online authorization; and local legacy projects appear under the owner account.

## Operating behavior

- Email is the login identifier. The administrator receives a random temporary password displayed once. The user changes it before downloading the calculation workspace.
- Local projects stay on the device, separated by account. This release captures no analytics and does not upload projects.
- Previously approved offline use can last up to 24 hours after the most recent online authorization. Revocation is checked against the server when the app returns online. Existing offline copies of the previously public version and previously shared source remain outside the new authorization boundary.
- Run cutover previews under a separate compatible test origin or localhost. Do not change production DNS or take the live release down to test credentials.

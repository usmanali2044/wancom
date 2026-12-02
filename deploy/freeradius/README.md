# WANCOM native PPPoE lab

The local lab runs Customer Service, Admin Service, Billing, and MySQL directly on macOS. It uses FreeRADIUS 3.2 with the REST module, an isolated Ethernet link between MikroTik CHR and Ubuntu, and a separate management link from CHR to FreeRADIUS.

## Native WANCOM services

1. Create separate MySQL databases for the lab and apply each service's Prisma schema. Do not point lab processes at WANCOM's operational database.
2. Follow the root README to bootstrap an administrator and initialize the package catalog. Put each service's database URL and its other settings in the local environment.
3. Set `LISTEN_HOST=127.0.0.1` for the three APIs. Set the same `INTERNAL_SERVICE_SECRET` on all three services, distinct staff JWT access and refresh secrets for Admin Service, and a separate `JWT_SECRET` for Customer Service. Restart sessions after deploying the new JWT format.
4. Run `npm start` in Admin and Billing, `npm run start:dev` in Customer Service, and `npm run dev` in the Admin Portal. Configure each service's URL and the portal API URL if using non-default ports.
5. Add a dealer, location, branch, manager, and lab subscriber through the Admin Portal. In the subscriber detail page, save a separate PPPoE password. A static IPv4 address and client MAC are optional.

## FreeRADIUS and virtual router

Install FreeRADIUS with REST support and `radclient`. On macOS the Homebrew formula is `freeradius-server`.

- Give FreeRADIUS and Customer Service the same random `RADIUS_BRIDGE_SECRET`.
- Give FreeRADIUS, Customer Service, and the lab CHR the same random `RADIUS_SHARED_SECRET`. Use a different value from the bridge secret.
- Start FreeRADIUS with `deploy/freeradius/run-local.sh` from a shell with the secrets exported. The script creates a private temporary configuration and leaves the installed configuration untouched.
- `WANCOM_RADIUS_API` defaults to `http://127.0.0.1:3000`. The default RADIUS ports are UDP 1812 for authentication and 1813 for accounting. Set `WANCOM_RADIUS_BIND_IP` and `WANCOM_RADIUS_CLIENT_IP` if the VM management network reaches the Mac on a non-loopback address. The client IP is the packet source seen by FreeRADIUS. QEMU user networking usually sends to the Mac via its guest gateway at `10.0.2.2`.
- Set `RADIUS_DISCONNECT_HOST` in Customer Service to the CHR management IP or an explicit VM port-forward destination. Set `RADIUS_DISCONNECT_PORT` to match that destination. The default is UDP 3799.
- On the dedicated CHR, add FreeRADIUS as a PPP RADIUS server. Enable PPP accounting and a one-minute interim interval. Configure an address pool and a PPPoE server on the interface wired to Ubuntu. Enable PAP on that isolated link, and set `/radius incoming` to accept Disconnect on the configured port. Keep test PPP credentials out of RouterOS local PPP secrets so the authentication request reaches FreeRADIUS.
- On Ubuntu, install `ppp` and bring up the Ethernet interface attached to the PPPoE network. Use `pppd` with its `rp-pppoe.so` or `pppoe.so` plugin and the lab subscriber's PPPoE credentials. Put the password in a root-readable file. A second Ubuntu interface can provide independent SSH management.

Use a current RouterOS release that supports RADIUS Message-Authenticator. Keep the RADIUS network isolated. PAP uses the PPPoE Ethernet link and should be tested only on the dedicated lab segment.

## Verification

1. Connect Ubuntu over PPPoE and check the assigned IP, advertised rate, and traffic to the PPP peer. Check the subscriber's NAS / Session view and accounting records.
2. Generate an invoice for the lab subscriber. Run overdue and enforcement jobs after the configured due date and grace period. Check that the active PPP session drops and that the same subscriber cannot reconnect.
3. Record a staff collection or complete a verified Stripe test checkout. Confirm that the invoice is paid, one renewal was applied, and Ubuntu reconnects.
4. Repeat delivery of the provider webhook. One payment should produce one ledger entry and one renewal. A declined or unfinished checkout should leave the invoice unpaid.

The CHR free license limits throughput per interface. Check the assigned rate policy independently of throughput unless using a CHR license suitable for the requested speeds.

## Stripe test mode

Configure these three variables in Billing's local environment, then restart Billing:

- `STRIPE_SECRET_KEY`, a Stripe server-side **test** key. Standard test keys start with `sk_test_`. A restricted test key or a disposable Stripe CLI sandbox key can also be used if it can create and retrieve Checkout Sessions.
- `STRIPE_WEBHOOK_SECRET`, the signing secret printed by the corresponding Stripe listener
- `STRIPE_CHECKOUT_RETURN_URL`, such as `http://127.0.0.1:3002/payments/return` for a local browser

Refresh the Stripe CLI test login if its credentials have expired. Run `stripe listen --forward-to 127.0.0.1:3002/webhooks/stripe` to forward Stripe sandbox events to your Mac. Use the same local port in the return URL, the Billing API base URLs, and the listener. A physical Android device can reach loopback URLs forwarded with `adb reverse`.

Stripe Checkout bills the invoice balance in PKR and stays in test mode. Use Stripe's test card and a lab invoice that meets the account's minimum charge. WANCOM applies the payment after the signed Stripe event arrives.

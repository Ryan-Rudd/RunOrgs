# Contributing to RunOrgs

Use a disposable company and fictional data. With Node 24 and a graphical desktop, run `npm ci` and `npm start` from the repository root. Choose **Try an example** to explore offline. See [local employees](docs/hermes.md) to run a real assignment and [the website guide](website/README.md) to work on the public site.

## Before opening a pull request

```sh
npm test
python3 -B desktop/linux/image/test_guest.py
python3 scripts/check-coverage.py
npm run build
```

For desktop changes, run `npm run test:e2e`. For employee computer changes, follow the [Linux check instructions](docs/linux.md#verification). A live check needs the specified runtime and local model. Keep the optional external tests separate. Report which checks ran and what you could verify.

Describe what changed, how to reproduce it and any effects on stored data, permissions or external requests. Keep credentials, private browser views, account data, databases and raw logs out of patches and screenshots.

[Report a bug](https://github.com/Ryan-Rudd/RunOrgs/issues/new?template=bug.yml) · [Suggest a feature](https://github.com/Ryan-Rudd/RunOrgs/issues/new?template=feature.yml) · [Report a security issue privately](SECURITY.md)

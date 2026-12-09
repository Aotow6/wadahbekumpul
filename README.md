# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Free Render deployment for Python APIs

The `Ai_Engginer/busy-hours/` and `Ai_Engginer/promo-recommender/` folders contain
separate FastAPI services.
The root [`render.yaml`](./render.yaml) deploys both as Docker Web Services in
Singapore on Render's Free plan. Create a private GitHub repository from this
workspace and create a Blueprint in Render from that repository.

Enter the cafe admin credentials for each service and `GEMINI_API_KEY` for
`busy-hours-api` in Render's environment settings. Render generates a separate
`PROMO_API_KEY` for each service. The backend that calls each API must send its key
in the `X-API-Key` header; do not expose these keys in browser code.

Render Free services sleep after 15 minutes without requests and may take about one
minute to wake up. Its 750 monthly free instance hours are shared by both services;
this setup is intended for testing and hobby use, not production with an SLA.

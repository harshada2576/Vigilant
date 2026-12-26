Vigilant/
├── docker-compose.yml                 # PostgreSQL 17 & Matrix Synapse services
├── homeserver.yaml.example            # Safe template for local Synapse configuration
├── synapse/                           # Local Synapse runtime data (secrets & DB gitignored)
├── frontend/                          # Next.js 16 application & Matrix WASM integration
│   ├── public/                        # Static assets, product previews & WASM binary
│   ├── src/
│   │   ├── app/                       # App Router (/, /login, /register, /security, /dashboard/*)
│   │   ├── components/                # UI primitives, landing, auth, brand, motion & dashboard
│   │   ├── lib/                       # Homeserver config, online status & utilities
│   │   ├── services/                  # matrixService.ts, payload validators & IndexedDB session vault
│   │   ├── store/                     # Zustand state (matrixStore.ts)
│   │   └── types/                     # TypeScript domain contracts
│   └── tests/                         # Node unit tests (matrixPayload & matrixSessionPayload)
└── docs/                              # Architecture, integration, testing & deployment docs

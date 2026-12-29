# Container images

Build all five images from the repository root with Docker Desktop running:

```powershell
.\docker\build-images.ps1
```

An optional tag can be supplied, for example `.\docker\build-images.ps1 -Tag demo`.
The script builds images locally and does not push them.

| Image | Container port |
| --- | ---: |
| `parttimejob/auth-service` | 8081 |
| `parttimejob/market-service` | 8082 |
| `parttimejob/payment-service` | 8083 |
| `parttimejob/chat-service` | 8084 |
| `parttimejob/frontend` | 80 |

The frontend image includes Nginx for the SPA and same-origin API/WebSocket
proxying. Put the containers on a network where the backend DNS names are
`auth-service`, `market-service`, `payment-service`, and `chat-service`, or
adjust `docker/nginx-frontend.conf` to match the deployment's service names.

Java images bind to `0.0.0.0` in the container; MarketService listens on
`0.0.0.0:8082`. Supply database URLs, passwords, JWT/signing secrets, internal
service URLs, and public checkout/frontend URLs through the deployment
platform's runtime environment or secret manager. They are not included in the
images or GitHub Actions workflows. Use the service-specific `.env.example`
files for local service setup. The root [`.env.devops.example`](../.env.devops.example)
is a consolidated deployment handoff; map its namespaced database and port
entries to the runtime variable names noted in the file. It is not a directly
loadable environment file. Do not copy local `.env` files into an image.

The frontend Nginx image serves HTTP on port 80. Terminate TLS at the AWS
ingress/load balancer or other deployment edge, and restrict public access
using that platform's network controls.

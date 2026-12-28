# RentFlow

A web app for managing rental properties. Owners list homes, create leases and confirm rent. Tenants see their leases, open the signed PDF and pay.

![Owner dashboard on a desktop](docs/dashboard.png)

It adapts to phones, tablets and desktops:

<img src="docs/phone.png" alt="Dashboard, menu and property list on a phone" width="640" />

## Features

| | Owner | Tenant |
| --- | --- | --- |
| **Properties** | Add, edit and delete their own | See the homes they rent |
| **Leases** | Create one with the tenant's email, upload the PDF | See their own, open the PDF |
| **Payments** | See rent for their properties, confirm cash or bank payments | Pay online with Razorpay, or record a cash or bank payment |

- **Private by default:** owners see only their own properties, and tenants see only their own leases and payments. Lease PDFs need a login too.
- **Checked payments:** the server verifies Razorpay's signature and takes the amount from Razorpay's order, not from the browser. The same payment can't be saved twice.

## Built with

- **Frontend:** React, React Router, Axios, Vite, plain CSS
- **Backend:** Node.js, Express, MongoDB with Mongoose, JWT, Multer, Razorpay

## Run it locally

You need Node.js 22 or newer and MongoDB (local or a MongoDB Atlas connection string).

```bash
git clone https://github.com/Hasini885/Real-estate-property-management.git
cd Real-estate-property-management

# Terminal 1: API on http://localhost:5000
cd backend
npm install
cp .env.example .env        # then set MONGO_URI and JWT_SECRET
npm run dev

# Terminal 2: app on http://localhost:5173
cd rentflow
npm install
cp .env.example .env.local
npm run dev
```

Register one owner and one tenant to try both sides. The Razorpay and Google Maps keys are optional.

## Tests

With MongoDB running:

```bash
cd backend
npm test
```

The tests call the real API and check who can see what, lease rules, PDF access and payments. They use a separate database, `rentflow-test`, which is emptied each time. GitHub Actions runs them and builds the frontend on every push.

## API

All routes except register and login need an `Authorization: Bearer <token>` header.

| Method | Route | Who |
| --- | --- | --- |
| POST | `/api/auth/register`, `/api/auth/login` | Anyone |
| GET | `/api/properties`, `/api/properties/:id` | Owner, tenant |
| POST | `/api/properties` | Owner |
| PUT, DELETE | `/api/properties/:id` | Owner |
| PUT | `/api/properties/assign/:id` | Owner |
| GET | `/api/leases`, `/api/leases/:id`, `/api/leases/:id/document` | Owner, tenant |
| POST | `/api/leases`, `/api/leases/upload` | Owner |
| GET | `/api/payments` | Owner, tenant |
| POST | `/api/payments`, `/api/payments/create-order`, `/api/payments/verify` | Tenant |
| PUT | `/api/payments/:id/confirm` | Owner |

## Project structure

```text
backend/     Express API: routes, controllers, models, middleware, tests
rentflow/    React app: pages, components, API client
```

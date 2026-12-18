# TP Express — API Produits avec MongoDB et Cache Redis

API REST construite avec **Express**, **MongoDB** et **Redis** permettant d'importer les produits depuis [DummyJSON](https://dummyjson.com/products) et de les interroger avec mise en cache Redis.

## Structure du projet

```text
├── index.js                         # Point d'entrée (connexion DB/Redis + démarrage serveur)
├── src/
│   ├── app.js                       # Configuration de l'application Express
│   ├── config/
│   │   ├── db.js                    # Connexion MongoDB
│   │   └── redis.js                 # Connexion Redis
│   ├── controllers/
│   │   └── productsController.js    # Logique des endpoints /seed/products et /products
│   ├── middlewares/
│   │   └── cache.js                 # Middleware de cache Redis et calcul de durée
│   └── routes/
│       └── productsRoutes.js        # Définition des routes
├── docker-compose.yml
└── package.json
```

## Prérequis

- Node.js (v18+)
- MongoDB (en local ou via Docker)
- Redis (en local ou via Docker)

## Installation

```bash
git clone <url-du-depot>
cd tp-express
npm install
```

### Démarrer MongoDB et Redis avec Docker (optionnel)

```bash
docker compose up -d
```

## Configuration

Variables d'environnement supportées (avec valeurs par défaut) :

| Variable | Description | Valeur par défaut |
| --- | --- | --- |
| `PORT` | Port du serveur Express | `3000` |
| `MONGO_URI` | URI de connexion MongoDB | `mongodb://localhost:27017` |
| `DB_NAME` | Nom de la base de données MongoDB | `tp_express` |
| `REDIS_URL` | URL de connexion Redis | `redis://localhost:6379` |
| `CACHE_TTL` | Durée de vie du cache Redis (en secondes) | `3600` |

## Démarrage

```bash
npm start
```

## Endpoints

### `GET /seed/products` (ou `POST /seed/products`)

Récupère tous les produits depuis `https://dummyjson.com/products?limit=0` et les insère dans MongoDB s'ils n'existent pas encore (basé sur le champ `id`). Invalide également le cache Redis `/products*` si de nouveaux produits sont insérés.

**Exemple de réponse :**

```json
{
  "message": "Products seeded successfully",
  "totalFetched": 194,
  "inserted": 194,
  "alreadyExisting": 0
}
```

### `GET /products`

Récupère les produits depuis MongoDB avec pagination via les paramètres `limit` et `skip`.

- `limit` *(optionnel, défaut : `30`)* : nombre maximum de produits retournés (`0` pour tout retourner).
- `skip` *(optionnel, défaut : `0`)* : nombre de produits à ignorer.

Un cache Redis est appliqué automatiquement pour toutes les URLs commençant par `/products` (clé basée sur l'URL complète, ex. `/products?limit=10&skip=5`).

Chaque réponse inclut :
- `cache` : `"HIT"` si la réponse provient du cache Redis, `"MISS"` si elle provient de MongoDB.
- `duration` : durée d'exécution de la requête (ex. `"12.34 ms"`).

**Exemple :**

```bash
curl "http://localhost:3000/products?limit=5&skip=10"
```

```json
{
  "products": [ ... ],
  "total": 194,
  "skip": 10,
  "limit": 5,
  "cache": "MISS",
  "duration": "14.82 ms"
}
```

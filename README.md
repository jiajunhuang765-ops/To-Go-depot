# To-Go Depot

A public product catalog. Customers search by product code or description and browse by category, with no account needed. They can also add products and quantities to a list and print it, laid out like an invoice. You log in with one password to manage products and categories.

It is one small Node server with no packages to install. Products are kept in a single SQLite file and images in a folder beside it, both in `DATA_DIR`.

## Put it online with Render

You need a GitHub account that holds this repository, and a Render account with a payment method. The free plan can't be used, because it has nowhere to keep your products.

1. On render.com choose **New**, then **Blueprint**, and pick this repository. Render reads the setup from `render.yaml`.
2. When it asks for `ADMIN_PASSWORD`, choose one of at least 12 characters and save it in a password manager. `STORE_NAME` is the starting store name; you can change it later on the site.
3. When the deploy finishes, open the address Render shows. Add `/admin` to log in.
4. To use your own domain, open the service's **Settings** and add it under **Custom Domains**.

## Settings

| Name | What it does |
| --- | --- |
| `ADMIN_PASSWORD` | Required, 12 characters or more. Changing it logs everyone out. |
| `STORE_NAME` | The starting store name. After that, change it on the site under **Store details**. |
| `DATA_DIR` | Where products and images are kept. It must be on storage that survives restarts. |
| `SITE_URL` | Optional, such as `https://www.example.com`. Used in links for search engines. |
| `PORT` | Defaults to 3000. |

## Printed lists

Log in and choose **Store details** at the bottom of the page to set the name, address, phone and email printed at the top. A customer's list stays in their own browser: it is not sent to you, so they print it or save it as a PDF and pass it on.

Back up the `DATA_DIR` folder: it is the whole store.

## Run it on your computer

Needs Node 22.13 or newer.

```bash
ADMIN_PASSWORD="choose-a-long-password" npm start
```

Then open http://localhost:3000. Run the tests with `npm test`.

# To-Go Depot

A public product catalog. Customers search by product code or description and browse by category, with no account needed. They can also add products and quantities to a list and print it, laid out like an invoice. You log in with one password to manage products and categories. The whole site is in English and Chinese; the flag at the top right switches between them.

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

## English and Chinese

The Chinese site has the same pages under `/zh`, so a link to a Chinese page opens in Chinese for anyone. Products and categories have a name in each language. If you fill in only one, both sites show it. Search looks at both languages, whichever site is open. The words on the site itself are in `public/text.js`.

Some product codes include a Chinese name, such as `02055绿像香米`. The English site shows just `02055`.

## The product list that came with the site

`seed/products.json` holds the starting products and categories. They are added once, the first time the site starts with that file. Codes already in your store are left as they are, and anything you edit or delete afterwards stays that way. To change a product, log in and edit it on the site, not in the file. `changes` at the end of the file lists corrections to products already in the store. Each one is made once. Products without a photo show their category's icon until you add one.

To mark a product out of stock, log in, open it, choose Edit product and set Stock to Out of stock. Customers then see "Out of stock" where the quantity arrows were.

`seed/photos.json` lists the photos in `seed/photos` and the product code each one belongs to, in batches. Each batch is added once in the same way, and only to products that have no photo yet.

## Product requests

A form at the bottom of the site lets customers ask for a product, with a name, a description and a picture. Nothing is emailed. Log in to read the requests: a bar at the top of the site says how many are waiting, and **Product requests** at the bottom opens them. Only you can see them and their pictures. The store keeps up to 200, so delete the ones you are done with.

## Customer registration

**Register**, at the bottom right of the site, opens a form for a customer's name, restaurant, company, address, phone and Texas sales tax number, with pictures of the owner's ID and the sales tax permit. The answers fill in the state's resale certificate (form 01-339) while they type, and they sign it on the screen. The signed certificate is kept as a PDF.

Registering also gives the customer a **Profile**, at the top right. They sign in with their phone number and the password they chose, see their details and certificate, and have their name and address filled in on lists. Passwords are kept only as salted hashes. If someone forgets theirs, **Make sign-in code** in **Registrations** gives you a code for them that works for 7 days.

Signed-in customers can tap the heart on any product. Their favorites are kept with their profile, and `/favorites` shows them with quantities, ready to order.

Log in and open **Registrations** at the bottom of the site to read them. Only you can open the papers. They are kept in `DATA_DIR/registrations`, never in this repository. Your store's name and address on the certificate come from **Store details**, so fill those in first. The blank form is `seed/certificate.pdf`; `public/certificate.js` says where each answer goes.

## Cup designs

The 90, 95 and 98 mm milk tea cups (codes such as PP90-16 or PET98-24) have a **Design this cup** button. Customers add a logo or text, place it on the cup and send it. A design can have at most 3 colors: pictures with more are brought down to 3, and the server makes the print file from a palette that cannot hold a fourth.

Text can be set in nine letter styles, each with Chinese letters. The fonts are in `public/fonts`, under the SIL Open Font License.

Log in and open **Cup designs** at the bottom of the site for the picture, the color codes and the print file: a transparent PNG, 2400 pixels wide, that goes once around the cup. `public/cup.js` holds the rules, with approximate cup shapes. Files are kept in `DATA_DIR/designs`.

## Printed lists

Log in and choose **Store details** at the bottom of the page to set the name, address, phone and email printed at the top. A customer's list stays in their own browser: it is not sent to you, so they print it or save it as a PDF and pass it on.

Back up the `DATA_DIR` folder: it is the whole store.

## Run it on your computer

Needs Node 22.13 or newer.

```bash
ADMIN_PASSWORD="choose-a-long-password" npm start
```

Then open http://localhost:3000. Run the tests with `npm test`.

## When the store moves to its own domain

1. Add the domain to the service in Render, and copy the DNS records it shows to the domain's registrar.
2. Set `SITE_URL` to the new address, deploy, and check that the store opens there.
3. **Remind the owner: make a QR code that opens the store at the new address.** They asked for this. Make it only once the new address works, so that printed codes point to the right place.

# Privacy policy — outline

The outline of the privacy policy of MawjaFlow. The **technical** parts are written with the facts of
the code, so they do not have to be checked again; the parts that depend on the owner (the contact
address, the legal mentions, the retention periods) are marked with ⬜ and have to be filled in
before the first publication.

The policy is about the app that the shop installs, not about the server of the shop. The wording
follows the GDPR (for the stores of the European Union) and the Tunisian law 2004-63 on the
protection of personal data (for the shops of Tunisia, where the authority is the INPDP).

---

## 1. Who publishes this app

⬜ Name of the publisher / company
⬜ Postal address
⬜ Contact email for the privacy questions
⬜ Name of the data protection officer or the contact of the representative, if the law requires one

## 2. What the app is

MawjaFlow is a mobile application (Android and iOS) that helps a small shop manage the stock of the
products it sells, with NFC stickers put on the products. It replaces the paper stock book: the
shop scans a sticker, records a reception, a sale or a count, and follows the stock, the expiry
dates and the margin of the products.

The application is **not** a point of sale, not a cash register, and it does not handle the data of
the customers of the shop.

## 3. The data that is processed

| Data                                                                                                              | Why                                                 | Where it is                                                                    |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| Email address and password of the user of the app                                                                 | to sign in and to isolate the data of each business | the authentication of Supabase (the password is hashed, the app never sees it) |
| Name, slug and website of the business                                                                            | to identify the shop and to import its catalogue    | the database                                                                   |
| The members of the business and their role (owner, staff)                                                         | to know who may do what                             | the database                                                                   |
| The products, the variants (size, colour, reference, purchase cost, selling price) and the address of their image | the catalogue of the shop                           | the database                                                                   |
| The batches: lot code, expiry date, quantity                                                                      | the stock and the expiry dates                      | the database                                                                   |
| The stickers: the identifier of the NFC sticker and the short identifier written on it                            | to know which product a sticker stands for          | the database                                                                   |
| The movements: date, kind, quantity, note                                                                         | the history of the stock                            | the database                                                                   |
| The push token of the phone                                                                                       | to send the stock alerts                            | the database, and the push service of Expo                                     |
| The thresholds of the low stock, the settings of the labels and of the periods                                    | the preferences of the shop                         | the database, or the phone                                                     |

The **identifier of the NFC sticker** is the identifier of a physical object the shop owns. It is not
an identifier of a person, and it is not readable by anyone but the shop.

## 4. The data that is NOT processed

- **no data of the customers**: the app never records who buys what;
- **no name, no phone number and no address of a person** (except the email address of a member of the business, for the account);
- **no location** of the phone or of the shop;
- **no contact list, no photo library, no camera** (except the QR code of a label, which the user scans on purpose);
- **no advertising identifier**, no profiling, no sale of the data;
- **no tracking or analytics SDK**: the app contains no third-party measurement tool;
- **no payment data**: the app never sees a card or a bank account.

## 5. The third parties

| Who                                                                                           | What                                                    | What leaves the device                                           |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------- |
| **Supabase** (supabase.com)                                                                   | the database, the authentication, the Edge Functions    | the whole business data, encrypted in transit                    |
| **Expo** (expo.dev)                                                                           | the push service, and the JavaScript updates of the app | the push token of the phone, and the request of an update        |
| **The provider of the language model** (MiniMax, OpenAI or OpenRouter — the owner chooses it) | the "AI product ideas" function                         | the anonymous patterns of the sales, described below             |
| **Apple and Google**                                                                          | the store that distributes the app                      | the account of the user of the app, the receipts of the purchase |

⬜ Name and address of the chosen provider of the language model, and the region of its servers

The app is built for Tunisia, and some of these services are outside Tunisia: the transfers that
follow are therefore transfers outside the country, and the owner has to name them and give the
guarantees of the law 2004-63 (and of the GDPR for the European customers of the store).

## 6. What the "AI product ideas" send, exactly

This is the most delicate part of the app, and it is written here word for word:

- the function reads the **categories of the products** of the shop and their **counts** (the pieces
  sold, the share of each category, and whether it rises or falls), over the last 90 days and the
  90 days before;
- it sends the model **the categories and their counts only**, plus the **kinds of products** of the
  shop (its categories), which is what tells the model what kind of shop this is;
- it sends **no product name** (the query does not even read it), **no price**, **no cost**, **no
  identifier of a product or of a batch**, **no name of the shop**, **no name of the user** and
  **no data of a customer**;
- the answer of the model is **a list of suggestions**. Nothing is ever written to the catalogue: the
  owner decides, and can dismiss a suggestion.

The service is the owner of the business, who reads the same data in the app.

## 7. The rights of the people

The data of the app is about the products of a shop. The only persons concerned are the members of
the business, who are employees or the owner.

- **the owner of the business** can read, change and delete everything of the business, and can
  remove a member;
- **a staff member** can read the data of the business and write the movements, but cannot remove
  the business, add a member, or dismiss a suggestion;
- the isolation is enforced by the database itself (the Row Level Security), not by the application:
  a modified application cannot read the data of another business;
- ⬜ how to exercise the rights (a dedicated email, and the identity check the owner asks for);
- ⬜ the right of access, of rectification, of erasure, of limitation and of opposition, and the
  right to complain to the INPDP (Tunisia) or to the authority of the country of the shop.

## 8. How long the data is kept

- the movements of the stock and the batches are kept as long as the business exists: they are the
  history of the shop, and the accountant needs them;
- the account and the session are kept as long as the user uses the app;
- ⬜ the retention of the exported files (the spreadsheet and the PDF are written on the phone, in the
  cache of the application: the phone decides how long they stay there);
- ⬜ the retention of the logs of the servers, and who can read them.

## 9. The security

- the traffic between the app and the database is encrypted (TLS);
- the password is hashed by the authentication service, and the app never sees it;
- the key of the language model, the key of the service role and the secrets of the functions stay on
  the server: they are never in the application;
- every request of the application is checked by the database against the business of the user;
- ⬜ the backups of the project, and how long they are kept;
- ⬜ what to do in case of a breach (the owner has to name a contact and a delay).

## 10. The children

The app is a tool for a shop, not for a child. It is not intended for persons under 15, and no
knowledge is gathered on purpose about them.

## 11. The changes of the policy

The policy is updated when the app changes. The version of the app and the date of the last update
are written at the bottom of the published policy.

⬜ the address where the versions of the policy are published, and how the users are told of a change

---

## Before publishing

- [ ] every ⬜ is filled
- [ ] the name of the provider of the language model is written, and its data policy is read
- [ ] the region of the database and of the functions is written
- [ ] the contact of the privacy questions receives the messages
- [ ] the date and the version of the app are written at the bottom
- [ ] the policy is linked from the store page of the app, and from the screen of the app

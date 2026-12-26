# all-india-boards-admin-backend

## Environment variables

For local development, copy `.env.example` to `.env` and replace the MongoDB
connection string and JWT secret with your own values. Keep `.env` private; it
is ignored by Git.

On Render, open the backend Web Service's **Environment** settings and add:

- `MONGO_URI`: the MongoDB connection string for your database.
- `JWT_SECRET`: a long, random secret used to sign and verify tokens.
- `RAZORPAY_KEY_ID`: your Razorpay test or live key ID.
- `RAZORPAY_KEY_SECRET`: the matching Razorpay test or live key secret.
- `BREVO_API_KEY`: the API key used to send order and password-reset emails.
- `SMTP_FROM`: a sender address verified in Brevo.
- `ADMIN_APP_URL`: the public URL of the deployed admin panel.

For `MONGO_URI`, use the complete connection string copied from MongoDB Atlas,
for example `mongodb+srv://dbUser:yourPassword@cluster.example.mongodb.net/yourDatabase?retryWrites=true&w=majority`.
In Render, set the variable name to `MONGO_URI` and paste only the connection
string as its value. Do not include `MONGO_URI=` or wrap the value in quotes.

Generate a JWT secret locally with:

```sh
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
```

Render provides `PORT` automatically. The server uses that value and defaults
to `5000` for local development, so do not commit a production port in `.env`
or hardcode one in Render. Save the environment changes and redeploy/restart
the service.

Use the matching Razorpay key ID and secret from the same Razorpay mode. Keep
the secret only in the backend environment; it must not be added to the
storefront or exposed with a `NEXT_PUBLIC_` prefix. Save the environment
changes and redeploy/restart the backend service.

To create the first admin using the MongoDB URI in the backend `.env`, set
`ADMIN_EMAIL` in PowerShell and run the one-time setup script:

```powershell
$env:ADMIN_EMAIL = "admin@example.com"
node .\createAdmin.js
Remove-Item Env:ADMIN_EMAIL
```

The script generates a strong temporary password and prints it only after
success. Store it securely. It will not overwrite an existing admin account.

The `.env` file is only local configuration; MongoDB stores the application
data. The backend connects to the database specified by `MONGO_URI`, whether
that value comes from local `.env` or Render's Environment settings.

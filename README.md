NOTE: currently, mirror ranking off and package caching is turned on, it'll be the inverse when deployed

## How to Run

### Prerequisites

Install the following:

* Git
* Docker either
  * Docker Desktop - Refer to [here](https://docs.docker.com/get-started/get-docker)
  * Docker Engine with the Docker Compose plugin - Refer to [here](https://docs.docker.com/engine/install/)
> **Warning:** Docker Desktop officially only supports Debian, Ubuntu, Red Hat Enterprise Linux (RHEL), and Fedora.  Docker Engine only supports Debian, Ubuntu, Raspberry Pi OS, Debian, Ubuntu, RHEL, and Fedora. If your distribution is not officially supported, refer to its distro-specific wiki instead of the linked official documentation.

### Start the Website

1. Clone the repository:

   ```bash
   git clone https://github.com/GinsengGhoul/csc131-project.git
   ```

2. Open the project folder:

   ```bash
   cd csc131-project
   ```

3. Start the Docker container:

   ```bash
   docker compose up -d
   ```
   or 

   ```bash
   docker compose up
   ```
   to see what the container is doing

4. Open the hosted website in your browser:

   ```text
   http://localhost
   ```

5. To stop the website, run:

   ```bash
   docker compose down
   ```

## Browser push notifications

In order to utilize browser push notification,
generate one VAPID key pair and add the values to `.env`:

```env
VAPID_PUBLIC_KEY=your_base64url_public_key
VAPID_PRIVATE_KEY=your_base64url_private_key
VAPID_SUBJECT=mailto:your-email@example.com
```

With Node.js installed the keys can be generated using:
```
npx web-push generate-vapid-keys
```

After enabling notifications in the browser, the temporary backend test route
can send a push to the browser:

```bash
curl -X POST http://localhost/api/push/test
```

The response reports how many subscriptions were attempted and how many sends
succeeded.

## Email notifications

Email notifications are being handled through Gmail. 
For Gmail, enable 2-Step Verification on the alert sending email account,
and create an App Password, then add these values to `.env`:

```env
MAIL_USERNAME=your-alert-email@gmail.com
MAIL_PASSWORD=your-16-character-app-password
MAIL_TO=your-recipient-email@example.com
```

The temporary email test route can be called with:

```bash
curl -X POST -d "" http://localhost/api/email/test
```

To test things in a live enviroment:
```bash
docker exec -it csusBMS sh
```

For version 1.0, only the map and dashboard are functional. The dashboard export feature is not yet complete.

## How to run backend tests

The normal profile must already be running. The output file contains user data
and password hashes; keep it private.

```sh
docker compose --profile test run --rm --no-deps database-test
```

## Individual services and database reset

Run a single step without its dependencies:

```sh
docker compose run --rm --no-deps backend-build
docker compose run --rm --no-deps database-provision
docker compose up -d --no-deps app
```

Provisioning DEMO data will not run unless it sees a fresh database and cannot be rerun against an existing
database. To delete **all database data**:

```sh
docker compose down
docker volume rm csc131-project_postgresSQL
```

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

To test things in a live enviroment:
```bash
docker exec -it csusBMS sh
```

For version 1.0, only the map and dashboard are functional. The dashboard export feature is not yet complete.

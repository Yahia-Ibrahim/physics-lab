# Deploy Physics Lab on Google Compute Engine

For one personal VM, build from the private repository with Docker Compose. This avoids managing a registry and keeps both services on the same machine. Choose prebuilt images when the VM is small, builds become frequent, or you want to roll back to the exact tested images.

| Method | VM needs | Best fit |
| --- | --- | --- |
| Build on the VM | Git, repository read access, Docker Compose and outbound package downloads | First deployment |
| Pull images | Docker Compose, a copy of the Compose file and registry read access | Repeated releases and rollbacks |

## Prepare the VM

These commands assume Ubuntu 24.04 LTS on an x86-64 Compute Engine VM. For light personal use, try 2 vCPUs and 4 GB of memory as a starting point. This is a sizing suggestion. Actual solver cost depends on the number of bodies and concurrent runs. Rendering uses the browser's GPU.

1. Connect to the VM over SSH. Give it outbound internet access for downloads, using Cloud NAT if needed.
2. Install [Docker Engine and the Compose plugin](https://docs.docker.com/engine/install/ubuntu/) using Docker's Ubuntu instructions. The commands below use `sudo` for Docker.
3. Verify the tools and start Docker at boot.

```sh
sudo systemctl enable --now docker
sudo docker version
sudo docker compose version
```

Keep the VPC firewall closed to application ports. Compose [binds the web service to loopback](https://docs.docker.com/engine/network/port-publishing/) on port 8181. Only the Compose network can reach the API container directly. Caddy serves the web app and [proxies WebSockets](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) along with HTTP requests under `/api/`.

## Option A · Build from GitHub

On the VM, install Git and create a dedicated SSH key for this repository. Use a new filename if the suggested key already exists.

```sh
sudo apt-get update
sudo apt-get install -y git openssh-client
mkdir -p ~/.ssh
chmod 700 ~/.ssh
ssh-keygen -t ed25519 -f ~/.ssh/physics_lab -C physics-lab-deploy
cat ~/.ssh/physics_lab.pub
```

In the private repository, open **Settings → Deploy keys → Add deploy key**. Paste only the public key and leave write access unchecked. [GitHub's deploy key guide](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys) explains how to rotate or revoke it. Verify [GitHub's SSH host fingerprint](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints) on first connection.

```sh
git clone -c core.sshCommand="ssh -i $HOME/.ssh/physics_lab -o IdentitiesOnly=yes" \
  git@github.com:Yahia-Ibrahim/physics-lab.git
cd physics-lab
sudo docker compose up --build --pull never -d --wait
sudo docker compose ps
curl -fsS http://127.0.0.1:8181/ > /dev/null
```

The Compose command builds the two local images. Docker still downloads missing base images during the build. For later updates, run `git pull --ff-only` inside the checkout and repeat the Compose startup command. Update between runs because restarting the API ends active simulations.

## Connect from your computer

Run this on your computer with the [Google Cloud CLI](https://docs.cloud.google.com/sdk/gcloud/reference/compute/ssh), substituting the instance, project and zone. Keep the SSH session open while using the app.

```sh
gcloud compute ssh VM_NAME --project=PROJECT_ID --zone=ZONE -- -N -L 127.0.0.1:8181:127.0.0.1:8181
```

Visit [http://127.0.0.1:8181](http://127.0.0.1:8181) and run an example. If a local copy is already running, change the **first** 8181 to 8282 and use port 8282 in the browser. For a VM without a public address, configure [IAP TCP forwarding](https://docs.cloud.google.com/iap/docs/using-tcp-forwarding) and add `--tunnel-through-iap` before `--`. IAP needs the appropriate IAM permissions and a firewall rule allowing its source range to SSH on port 22.

**Sharing with others** requires additional setup. The application has no built-in login or request quotas. Put an authenticated HTTPS reverse proxy in front of the loopback listener, forward both HTTP and WebSocket upgrades, and limit requests and concurrent sessions before allowing public traffic. Keep the API private. Each run lives in one process, so keep a single API worker and replica.

## Option B · Pull tested images

The [workflow](../.github/workflows/ci.yml) tests every push to `main` and pull request. Publication is manual. To publish a pair of Linux x86-64 images, open **Actions → Physics Lab → Run workflow**, select `main`, and enable **Publish tested images to GitHub Container Registry**. After a successful run, copy the full commit SHA from its summary. Confirm both packages have private visibility.

On the VM, use a directory containing the [Compose file](../docker-compose.yml) from that commit. You can copy the file over SSH without cloning the repository. Log in to [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry) with a GitHub username and a classic token with `read:packages` and access to both packages. Enter the token at the password prompt. Keep it out of Git and the Compose file.

```sh
sudo docker login ghcr.io -u YOUR_GITHUB_USERNAME
```

Set the following values in a local `.env` next to `docker-compose.yml`. Replace the placeholder with the published commit SHA.

```dotenv
IMAGE_PREFIX=ghcr.io/yahia-ibrahim/physics-lab
IMAGE_TAG=FULL_COMMIT_SHA
```

```sh
sudo docker compose pull
sudo docker compose up --no-build --pull never -d --wait
sudo docker compose ps
sudo docker logout ghcr.io
```

To roll back, restore the previous SHA and matching Compose file, then repeat the login, pull and startup steps. To return to source builds, remove both image variables first.

[Google Artifact Registry](https://docs.cloud.google.com/artifact-registry/docs/integrate-compute) is another option if you want VM service-account access. Grant the VM identity Artifact Registry Reader on the repository, verify the VM's access scopes, and [configure Docker authentication](https://docs.cloud.google.com/artifact-registry/docs/docker/authentication) for the regional registry. You would need to publish both images there with the matching prefix and tag. The supplied workflow targets GitHub Container Registry.

## Operations

- `sudo docker compose ps` shows health and port bindings.
- `sudo docker compose logs --tail=100 api web` shows recent logs.
- `sudo docker compose down` stops the stack and removes its containers.
- If the browser loads but a run fails, check that the POST returns 201 and the WebSocket upgrades on the same origin. With Node 22 and a checkout, `node scripts/smoke.mjs` checks the entire path.
- Runs and rewind history are ephemeral. A container restart or lost connection ends the run. There is no database to back up.

#!/usr/bin/env bash
# Build the test shop of this pack in a DDEV project, as the Webship Workspace's shop plugin builds one: the open-source
# production template of the shop at the release pinned below, on a shopware6 project (nginx, PHP 8.4, MariaDB 11.4,
# Node.js 24), installed in production mode with its free demo catalogue (swag/demo-data, MIT); then, through the
# shop's own Admin API, the role and the accounts of the administration and the customer account of the suite. A
# worker in the web container consumes the shop's message queue (its mails go to DDEV's Mailpit). It is what CI runs; on
# a machine with Docker and DDEV it makes the same shop.
#
#   SITE_DIR=<folder>   where the project goes (default: ../shopware-site beside the pack)
#   COUNTS_ONLY=1       build nothing: print what the shop holds, one count a line (a run must leave them as it found them)
#   TIDY_ONLY=1         build nothing: remove what a stopped run may leave (orders, guest customers, "Test " products
#                       and promotions)
#
# The shop answers at https://shopwaresteps.ddev.site, the address cucumber.js opens by default.
set -euo pipefail

PACK="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-${PACK}/../shopware-site}"
NAME=shopwaresteps
URL="https://${NAME}.ddev.site"
RELEASE=6.7.17.0
DEMO_DATA=2.1.0
FILES=webship
PASSWORD='dD.123123ddd'

# The site script in the web container; what is piped in reaches it.
site() {
  ( cd "${SITE_DIR}" && ddev exec "php ${FILES}/shopware-site.php $1" )
}
# The answers of the site script: the installer's account (it may do everything), the role "Catalogue editor" (the
# products only), the accounts of the administration (administrator, an administrator; editor, a catalogue editor) and
# the customer account of the storefront.
answers() {
  python3 -c 'import json, sys
p = sys.argv[1]
privileges = json.load(open(sys.argv[2]))
print(json.dumps({
  "login": {"username": "admin", "password": "shopware"},
  "roles": [{"name": "Catalogue editor", "description": "Works on the products only.", "privileges": privileges}],
  "accounts": [
    {"username": "administrator", "firstName": "Ada", "lastName": "Administrator", "email": "administrator@example.com", "password": p, "admin": True},
    {"username": "editor", "firstName": "Eddie", "lastName": "Editor", "email": "editor@example.com", "password": p, "admin": False, "role": "Catalogue editor"}],
  "customers": [
    {"email": "customer@example.com", "password": p, "firstName": "Casey", "lastName": "Customer", "street": "1 Example Street", "zipcode": "10115", "city": "Berlin", "number": "WS-10001"}]}))' "${PASSWORD}" "${PACK}/site/catalogue-editor-privileges.json"
}
# One SQL query in the database container, its answer without headers.
sql() {
  ( cd "${SITE_DIR}" && ddev mysql -N -B -e "$1" < /dev/null )
}

if [ "${COUNTS_ONLY:-}" = 1 ] ; then
  for table in product category customer customer_address order promotion acl_role user property_group_option product_manufacturer ; do
    echo "${table}: $(sql "SELECT COUNT(*) FROM \`${table}\`")"
  done
  echo "guest customers: $(sql 'SELECT COUNT(*) FROM customer WHERE guest = 1')"
  echo "products named Test: $(sql "SELECT COUNT(*) FROM product_translation WHERE name LIKE 'Test %'")"
  exit 0
fi
if [ "${TIDY_ONLY:-}" = 1 ] ; then
  answers | site tidy
  exit 0
fi

mkdir -p "${SITE_DIR}"
SITE_DIR="$(cd "${SITE_DIR}" && pwd)"
cd "${SITE_DIR}"

ddev config --project-type=shopware6 --project-name="${NAME}" --docroot=public --php-version=8.4 --database=mariadb:11.4 \
  --webserver-type=nginx-fpm --nodejs-version=24 < /dev/null
# The web container never takes more than 2 GB, the database container 1 GB.
cat > .ddev/docker-compose.memory.yaml <<'YAML'
services:
  web:
    mem_limit: 2g
  db:
    mem_limit: 1g
YAML
# The shop's message queue (order mails, indexing) and its scheduled tasks, run by a worker in the web container.
cat > .ddev/config.shopware.yaml <<'YAML'
web_extra_daemons:
  - name: "messenger"
    command: "while true; do php bin/console messenger:consume async low_priority --time-limit=300 --memory-limit=256M -q; sleep 1; done"
    directory: /var/www/html
YAML

echo "Starting the project."
ddev start -y < /dev/null

echo "The shop ${RELEASE} (its production template) and its demo catalogue ${DEMO_DATA}."
ddev composer create-project "shopware/production:${RELEASE}" --no-interaction < /dev/null
ddev composer require "swag/demo-data:${DEMO_DATA}" --no-interaction < /dev/null

# Production mode: DDEV would write APP_ENV=dev into .env.local at every start; the build writes the file itself.
ddev config --disable-settings-management=true < /dev/null
cat > .env.local <<ENV
DATABASE_URL="mysql://db:db@db:3306/db"
APP_ENV="prod"
APP_URL="${URL}"
MAILER_DSN="smtp://127.0.0.1:1025?encryption=&auth_mode="
ENV
# The administration's own worker stays off: the worker of the web container consumes the queue.
mkdir -p config/packages
cat > config/packages/zz-webship.yaml <<'YAML'
shopware:
  admin_worker:
    enable_admin_worker: false
YAML

echo "Installing the shop."
ddev exec "bin/console system:install --basic-setup --create-database --drop-database --force" < /dev/null
ddev exec "bin/console plugin:refresh && bin/console plugin:install --activate SwagPlatformDemoData" < /dev/null
ddev exec "bin/console cache:clear" < /dev/null
ddev restart < /dev/null

echo "The role, the accounts of the administration and the customer account of the suite."
mkdir -p "${FILES}"
cp "${PACK}/site/shopware-site.php" "${FILES}/"
answers | site configure
ddev exec "bin/console cache:clear" < /dev/null

echo "The shop: ${URL}"
[ -n "${GITHUB_ENV:-}" ] && echo "LAUNCH_URL=${URL}" >> "${GITHUB_ENV}"
exit 0

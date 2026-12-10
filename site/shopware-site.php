<?php
/**
 * Sets up the test shop through its own Admin API, run in the web container:
 *
 *   php shopware-site.php <command> < answers.json
 *
 * The answers come on standard input as JSON, so no password is ever on a command line:
 *   {"login": {"username": "...", "password": "..."},        an account of the administration that may do everything
 *    "accounts": [{"username", "firstName", "lastName", "email", "password", "admin": true|false, "role": "<name>"}],
 *    "roles": [{"name": "...", "description": "...", "privileges": [...]}],
 *    "customers": [{"email", "password", "firstName", "lastName", "street", "zipcode", "city"}]}
 *
 * Commands:
 *   configure   the roles, the accounts of the administration and the customer accounts (made, or their passwords and
 *               roles set again when they exist), and the shop's settings the suite relies on
 *   tidy        removes what a stopped test run may leave: the orders, the guest customers, the promotions and the
 *               products whose names start with "Test " (a run removes its own at the end of each scenario)
 *   cancel      deletes the accounts and customer accounts named in the answers (the roles stay)
 *
 * The API answers at http://127.0.0.1 inside the web container (API_URL changes it).
 */

$api = rtrim(getenv('API_URL') ?: 'http://127.0.0.1', '/');
$command = $argv[1] ?? '';
$answers = json_decode(stream_get_contents(STDIN) ?: '{}', true) ?: [];

function call(string $method, string $path, ?array $body = null, ?string $token = null): array
{
    global $api;
    $ch = curl_init($api . $path);
    $headers = ['Content-Type: application/json', 'Accept: application/json'];
    if ($token) {
        $headers[] = 'Authorization: Bearer ' . $token;
    }
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 120,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }
    $out = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $data = json_decode((string) $out, true);
    if ($code >= 400) {
        $detail = $data['errors'][0]['detail'] ?? substr((string) $out, 0, 300);
        fwrite(STDERR, "{$method} {$path}: {$code} {$detail}\n");
        exit(1);
    }
    return is_array($data) ? $data : [];
}

function token(array $login): string
{
    if (empty($login['username']) || empty($login['password'])) {
        fwrite(STDERR, "No login in the answers.\n");
        exit(1);
    }
    $r = call('POST', '/api/oauth/token', [
        'grant_type' => 'password', 'client_id' => 'administration', 'scope' => 'write user-verified',
        'username' => $login['username'], 'password' => $login['password'],
    ]);
    return $r['access_token'];
}

/** The ids of the entities of a kind that match the filters. */
function ids(string $token, string $entity, array $filter, int $limit = 500): array
{
    $r = call('POST', "/api/search-ids/{$entity}", ['filter' => $filter, 'limit' => $limit], $token);
    return $r['data'] ?? [];
}

function first(string $token, string $entity, array $filter, array $associations = []): ?array
{
    $body = ['filter' => $filter, 'limit' => 1];
    if ($associations) {
        $body['associations'] = $associations;
    }
    $r = call('POST', "/api/search/{$entity}", $body, $token);
    return $r['data'][0] ?? null;
}

function eq(string $field, $value): array
{
    return ['type' => 'equals', 'field' => $field, 'value' => $value];
}

function delete_all(string $token, string $entity, array $ids): int
{
    if (!$ids) {
        return 0;
    }
    // An account of the administration is deleted by its own route: the sync route refuses the entity "user" to a
    // token of the scope "write user-verified".
    if ($entity === 'user') {
        foreach ($ids as $id) {
            call('DELETE', "/api/user/{$id}", null, $token);
        }
        return count($ids);
    }
    $payload = array_map(fn ($id) => ['id' => $id], $ids);
    call('POST', '/api/_action/sync', [['action' => 'delete', 'entity' => $entity, 'payload' => $payload]], $token);
    return count($ids);
}

$token = token($answers['login'] ?? []);

if ($command === 'configure') {
    // The settings: the first-run wizard done, so the administration opens on its dashboard.
    call('POST', '/api/_action/system-config/batch', ['null' => [
        'core.frw.completedAt' => date('c'),
    ]], $token);

    $roleIds = [];
    foreach ($answers['roles'] ?? [] as $role) {
        $found = first($token, 'acl-role', [eq('name', $role['name'])]);
        $id = $found['id'] ?? bin2hex(random_bytes(16));
        call($found ? 'PATCH' : 'POST', $found ? "/api/acl-role/{$id}" : '/api/acl-role', [
            'id' => $id, 'name' => $role['name'], 'description' => $role['description'] ?? '', 'privileges' => $role['privileges'],
        ], $token);
        $roleIds[$role['name']] = $id;
        echo "Role: {$role['name']}\n";
    }

    $locale = first($token, 'locale', [eq('code', 'en-GB')]);
    foreach ($answers['accounts'] ?? [] as $a) {
        $found = first($token, 'user', [eq('username', $a['username'])]);
        $id = $found['id'] ?? bin2hex(random_bytes(16));
        $user = [
            'id' => $id, 'username' => $a['username'], 'firstName' => $a['firstName'], 'lastName' => $a['lastName'],
            'email' => $a['email'], 'password' => $a['password'], 'admin' => (bool) ($a['admin'] ?? false),
            'localeId' => $found['localeId'] ?? $locale['id'], 'active' => true,
        ];
        call($found ? 'PATCH' : 'POST', $found ? "/api/user/{$id}" : '/api/user', $user, $token);
        if (!empty($a['role'])) {
            if (empty($roleIds[$a['role']])) {
                $r = first($token, 'acl-role', [eq('name', $a['role'])]);
                $roleIds[$a['role']] = $r['id'] ?? null;
            }
            if ($roleIds[$a['role']]) {
                call('POST', '/api/_action/sync', [['action' => 'upsert', 'entity' => 'acl_user_role', 'payload' => [
                    ['userId' => $id, 'aclRoleId' => $roleIds[$a['role']]],
                ]]], $token);
            }
        }
        echo "Account: {$a['username']}" . (!empty($a['admin']) ? ' (administrator)' : (!empty($a['role']) ? " ({$a['role']})" : '')) . "\n";
    }

    if (!empty($answers['customers'])) {
        $channel = first($token, 'sales-channel', [eq('typeId', '8a243080f92e4c719546314b577cf82b')]);
        $salutation = first($token, 'salutation', [eq('salutationKey', 'not_specified')]);
        foreach ($answers['customers'] as $c) {
            $found = first($token, 'customer', [eq('email', $c['email']), eq('guest', false)]);
            $id = $found['id'] ?? bin2hex(random_bytes(16));
            if ($found) {
                call('PATCH', "/api/customer/{$id}", ['id' => $id, 'password' => $c['password'], 'active' => true], $token);
            } else {
                $address = bin2hex(random_bytes(16));
                call('POST', '/api/customer', [
                    'id' => $id, 'email' => $c['email'], 'password' => $c['password'], 'firstName' => $c['firstName'],
                    'lastName' => $c['lastName'], 'salutationId' => $salutation['id'], 'customerNumber' => $c['number'] ?? ('WS-' . substr($id, 0, 6)),
                    'groupId' => $channel['customerGroupId'], 'salesChannelId' => $channel['id'],
                    'languageId' => $channel['languageId'], 'defaultPaymentMethodId' => $channel['paymentMethodId'],
                    'defaultBillingAddressId' => $address, 'defaultShippingAddressId' => $address, 'active' => true,
                    'addresses' => [[
                        'id' => $address, 'firstName' => $c['firstName'], 'lastName' => $c['lastName'],
                        'salutationId' => $salutation['id'], 'street' => $c['street'], 'zipcode' => $c['zipcode'],
                        'city' => $c['city'], 'countryId' => $channel['countryId'],
                    ]],
                ], $token);
            }
            echo "Customer: {$c['email']}\n";
        }
    }
    exit(0);
}

if ($command === 'tidy') {
    $n = delete_all($token, 'order', ids($token, 'order', []));
    $n += delete_all($token, 'customer', ids($token, 'customer', [eq('guest', true)]));
    $n += delete_all($token, 'promotion', ids($token, 'promotion', [['type' => 'prefix', 'field' => 'name', 'value' => 'Test ']]));
    $n += delete_all($token, 'product', ids($token, 'product', [['type' => 'prefix', 'field' => 'name', 'value' => 'Test ']]));
    echo "Removed {$n} item(s) a test run left.\n";
    exit(0);
}

if ($command === 'cancel') {
    foreach ($answers['accounts'] ?? [] as $a) {
        $ids = ids($token, 'user', [eq('username', $a['username'])]);
        if (delete_all($token, 'user', $ids)) {
            echo "Deleted the account {$a['username']}.\n";
        }
    }
    foreach ($answers['customers'] ?? [] as $c) {
        $ids = ids($token, 'customer', [eq('email', $c['email']), eq('guest', false)]);
        if (delete_all($token, 'customer', $ids)) {
            echo "Deleted the customer account {$c['email']}.\n";
        }
    }
    exit(0);
}

fwrite(STDERR, "Usage: php shopware-site.php configure|tidy|cancel < answers.json\n");
exit(2);

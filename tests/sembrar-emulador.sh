#!/usr/bin/env bash
# Crea 2 usuarios de prueba en el EMULADOR (nunca en un proyecto real):
#   admin@demo.test / demo1234  -> socio admin
#   socio@demo.test / demo1234  -> socio normal
# Requiere `npm run emulador` corriendo.
set -euo pipefail
AUTH="http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo"
DB="http://127.0.0.1:8081/v1/projects/demo-medicar/databases/(default)/documents"

crear() { # correo nombre rol
  local uid
  uid=$(curl -s -X POST "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"demo1234\",\"returnSecureToken\":true}" \
    | python3 -c "import sys,json;print(json.load(sys.stdin)['localId'])")
  curl -s -X PATCH "$DB/socios/$uid" -H "Authorization: Bearer owner" -H 'Content-Type: application/json' \
    -d "{\"fields\":{\"nombre\":{\"stringValue\":\"$2\"},\"rol\":{\"stringValue\":\"$3\"},\"activo\":{\"booleanValue\":true}}}" > /dev/null
  echo "✓ $1 ($3) uid=$uid"
}
crear admin@demo.test "Admin Demo" admin
crear socio@demo.test "Socio Demo" socio

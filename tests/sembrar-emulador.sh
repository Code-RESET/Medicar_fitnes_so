#!/usr/bin/env bash
# Crea en el EMULADOR (nunca en un proyecto real) 3 socios y su negocio:
#   karen@demo.test / demo1234   -> Karen
#   miguel@demo.test / demo1234  -> Miguel
#   carlos@demo.test / demo1234 -> Carlos
# y el documento negocios/medicar con los 3 uid en `miembros`.
# Además crea intruso@demo.test (cuenta válida que NO es socio).
# Requiere `npm run emulador` corriendo.
set -euo pipefail
AUTH="http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo"
DB="http://127.0.0.1:8081/v1/projects/demo-medicar/databases/(default)/documents"

crear_cuenta() { # correo -> imprime uid
  curl -s -X POST "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"demo1234\",\"returnSecureToken\":true}" \
    | python3 -c "import sys,json;print(json.load(sys.stdin)['localId'])"
}

A=$(crear_cuenta karen@demo.test)
B=$(crear_cuenta miguel@demo.test)
C=$(crear_cuenta carlos@demo.test)
crear_cuenta intruso@demo.test > /dev/null

curl -s -X PATCH "$DB/negocios/medicar" -H "Authorization: Bearer owner" -H 'Content-Type: application/json' -d "{
  \"fields\": {
    \"nombre\":   {\"stringValue\": \"Medicar\"},
    \"miembros\": {\"arrayValue\": {\"values\": [{\"stringValue\": \"$A\"}, {\"stringValue\": \"$B\"}, {\"stringValue\": \"$C\"}]}},
    \"nombres\":  {\"mapValue\": {\"fields\": {
      \"$A\": {\"stringValue\": \"Karen\"}, \"$B\": {\"stringValue\": \"Miguel\"}, \"$C\": {\"stringValue\": \"Carlos\"}
    }}}
  }
}" > /dev/null
echo "✓ negocio 'medicar' con socios Karen ($A), Miguel ($B), Carlos ($C) + intruso@demo.test"

# Backend environment configuration

Set `SECRET_KEY` in the backend environment (or local `backend/.env`) to a
random secret of at least 32 bytes. Do not commit production secrets. Django
uses this key to sign sessions and JWTs. Rotating it invalidates existing JWTs
and signed sessions, so users will need to sign in again.

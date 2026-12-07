commands: 
python -m pip install django djangorestframework django-cors-headers "psycopg[binary]" djangorestframework-simplejwt drf-spectacular python-decouple pillow django-filter



python -m pip freeze | Out-File -Encoding utf8 requirements.txt


python -m pip list
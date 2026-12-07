from time import time

from django.conf import settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import User


class SecretKeyConfigurationTests(APITestCase):
    def test_configured_signing_key_meets_sha256_hmac_minimum(self):
        self.assertGreaterEqual(len(settings.SECRET_KEY.encode('utf-8')), 32)


class LogoutApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email='auth@example.com',
            password='StrongPassword123!',
        )
        self.login_url = reverse('token_obtain_pair')
        self.refresh_url = reverse('token_refresh')
        self.logout_url = reverse('token_logout')
        login = self.client.post(
            self.login_url,
            {'email': 'auth@example.com', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.refresh = login.data['refresh']

    def test_valid_refresh_token_is_blacklisted(self):
        response = self.client.post(
            self.logout_url,
            {'refresh': self.refresh},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {'detail': 'Logout successful.'})
        self.assertNotIn(self.refresh, str(response.data))

    def test_blacklisted_refresh_token_cannot_be_refreshed(self):
        self.client.post(self.logout_url, {'refresh': self.refresh}, format='json')

        response = self.client.post(
            self.refresh_url,
            {'refresh': self.refresh},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_missing_refresh_token_is_rejected_safely(self):
        response = self.client.post(self.logout_url, {}, format='json')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data, {'detail': 'A refresh token is required.'})

    def test_malformed_refresh_token_is_rejected_safely(self):
        response = self.client.post(
            self.logout_url,
            {'refresh': 'not-a-refresh-token'},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn('not-a-refresh-token', str(response.data))

    def test_expired_refresh_token_is_rejected_safely(self):
        expired = RefreshToken.for_user(self.user)
        expired['exp'] = int(time()) - 1

        response = self.client.post(
            self.logout_url,
            {'refresh': str(expired)},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn(str(expired), str(response.data))

    def test_already_blacklisted_refresh_token_is_handled_safely(self):
        self.client.post(self.logout_url, {'refresh': self.refresh}, format='json')

        response = self.client.post(
            self.logout_url,
            {'refresh': self.refresh},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn(self.refresh, str(response.data))

    def test_existing_login_and_refresh_flow_still_works(self):
        refreshed = self.client.post(
            self.refresh_url,
            {'refresh': self.refresh},
            format='json',
        )

        self.assertEqual(refreshed.status_code, status.HTTP_200_OK)
        self.assertIn('access', refreshed.data)
        self.assertIn('refresh', refreshed.data)

        second_refresh = self.client.post(
            self.refresh_url,
            {'refresh': refreshed.data['refresh']},
            format='json',
        )
        self.assertEqual(second_refresh.status_code, status.HTTP_200_OK)


class CurrentUserApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email='mudasir@example.com',
            password='StrongPassword123!',
            first_name='Mudasir',
            last_name='Khan',
        )
        self.other_user = User.objects.create_user(
            email='other@example.com',
            password='StrongPassword123!',
            first_name='Other',
            last_name='Person',
        )
        self.url = reverse('current_user')

    def authenticate_as(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

    def test_authenticated_user_receives_only_their_identity_fields(self):
        self.authenticate_as(self.user)

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {
            'id': self.user.id,
            'first_name': 'Mudasir',
            'last_name': 'Khan',
            'full_name': 'Mudasir Khan',
            'username': 'mudasir@example.com',
            'email': 'mudasir@example.com',
        })
        self.assertNotIn('password', response.data)
        self.assertNotIn('refresh', response.data)
        self.assertNotIn('access', response.data)

    def test_unauthenticated_request_is_rejected(self):
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_identity_is_taken_from_the_authenticated_token(self):
        self.authenticate_as(self.user)

        response = self.client.get(self.url)

        self.assertEqual(response.data['id'], self.user.id)
        self.assertNotEqual(response.data['id'], self.other_user.id)
        self.assertEqual(response.data['email'], self.user.email)

    def test_empty_name_fields_return_an_empty_full_name(self):
        user = User.objects.create_user(email='noname@example.com', password='StrongPassword123!')
        self.authenticate_as(user)

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['first_name'], '')
        self.assertEqual(response.data['last_name'], '')
        self.assertEqual(response.data['full_name'], '')
        self.assertEqual(response.data['username'], 'noname@example.com')

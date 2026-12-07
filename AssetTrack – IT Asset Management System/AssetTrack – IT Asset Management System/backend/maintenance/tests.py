import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from rest_framework.test import APIClient

from assets.models import Asset, AssetCategory, AssetMaintenance


@pytest.fixture
def authenticated_client(django_user_model):
    user = django_user_model.objects.create_user(
        email='maintenanceadmin@example.com',
        password='TestPass@123'
    )
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def maintenance_category():
    return AssetCategory.objects.create(name='Maintenance Devices', code='MAINT')


@pytest.fixture
def maintenance_asset(maintenance_category):
    return Asset.objects.create(
        name='Maintenance Laptop',
        category=maintenance_category,
        status='available'
    )


@pytest.mark.django_db
class TestAssetMaintenanceAPI:
    endpoint = '/api/maintenance/'

    def payload(self, asset, **overrides):
        data = {
            'asset': asset.id,
            'issue_title': '  Replace cooling fan  ',
            'description': '  Laptop overheating  ',
            'reported_date': '2026-12-01',
            'vendor': '  Repair Partner  ',
            'cost': '125.50',
            'notes': '  Urgent repair  ',
        }
        data.update(overrides)
        return data

    def create_record(self, client, asset, **overrides):
        return client.post(self.endpoint, self.payload(asset, **overrides), format='json')

    def test_create_sets_open_status_asset_status_and_trims_text(
        self, authenticated_client, maintenance_asset
    ):
        response = self.create_record(authenticated_client, maintenance_asset)

        assert response.status_code == 201
        assert response.data['status'] == 'open'
        assert response.data['issue_title'] == 'Replace cooling fan'
        assert response.data['description'] == 'Laptop overheating'
        assert response.data['vendor'] == 'Repair Partner'
        assert response.data['notes'] == 'Urgent repair'
        assert response.data['asset_tag'] == maintenance_asset.asset_tag
        maintenance_asset.refresh_from_db()
        assert maintenance_asset.status == 'under_maintenance'

    def test_rejects_inactive_or_unavailable_assets(
        self, authenticated_client, maintenance_asset
    ):
        maintenance_asset.is_active = False
        maintenance_asset.save(update_fields=['is_active'])
        inactive = self.create_record(authenticated_client, maintenance_asset)
        assert inactive.status_code == 400
        assert 'asset' in inactive.data

        maintenance_asset.is_active = True
        maintenance_asset.status = 'allocated'
        maintenance_asset.save(update_fields=['is_active', 'status'])
        unavailable = self.create_record(authenticated_client, maintenance_asset)
        assert unavailable.status_code == 400
        assert 'asset' in unavailable.data

    def test_validates_required_title_nonnegative_cost_and_create_status(
        self, authenticated_client, maintenance_asset
    ):
        missing_title = self.create_record(authenticated_client, maintenance_asset, issue_title='')
        blank_title = self.create_record(authenticated_client, maintenance_asset, issue_title='   ')
        negative_cost = self.create_record(authenticated_client, maintenance_asset, cost='-1.00')
        non_open_status = self.create_record(
            authenticated_client, maintenance_asset, status='in_progress'
        )

        assert missing_title.status_code == 400 and 'issue_title' in missing_title.data
        assert blank_title.status_code == 400 and 'issue_title' in blank_title.data
        assert negative_cost.status_code == 400 and 'cost' in negative_cost.data
        assert non_open_status.status_code == 400 and 'status' in non_open_status.data

    def test_active_record_is_unique_per_asset_and_completed_history_is_retained(
        self, authenticated_client, maintenance_asset
    ):
        created = self.create_record(authenticated_client, maintenance_asset)
        record_id = created.data['id']
        progress = authenticated_client.patch(
            f'{self.endpoint}{record_id}/', {'status': 'in_progress'}, format='json'
        )
        duplicate = self.create_record(authenticated_client, maintenance_asset)
        assert progress.status_code == 200
        assert duplicate.status_code == 400 and 'asset' in duplicate.data

        completed = authenticated_client.patch(
            f'{self.endpoint}{record_id}/',
            {'status': 'completed', 'completed_date': '2026-12-05'},
            format='json'
        )
        assert completed.status_code == 200
        maintenance_asset.refresh_from_db()
        assert maintenance_asset.status == 'available'
        assert AssetMaintenance.objects.filter(pk=record_id).exists()

        reopened = authenticated_client.patch(
            f'{self.endpoint}{record_id}/', {'status': 'open'}, format='json'
        )
        edited = authenticated_client.patch(
            f'{self.endpoint}{record_id}/', {'notes': 'Changed'}, format='json'
        )
        assert reopened.status_code == 400 and 'status' in reopened.data
        assert edited.status_code == 400 and 'status' in edited.data

        next_record = self.create_record(authenticated_client, maintenance_asset)
        assert next_record.status_code == 201
        assert AssetMaintenance.objects.filter(asset=maintenance_asset).count() == 2

    def test_enforces_forward_workflow_and_completion_date_rules(
        self, authenticated_client, maintenance_asset
    ):
        created = self.create_record(authenticated_client, maintenance_asset)
        record_id = created.data['id']

        skip = authenticated_client.patch(
            f'{self.endpoint}{record_id}/',
            {'status': 'completed', 'completed_date': '2026-12-03'}, format='json'
        )
        assert skip.status_code == 400 and 'status' in skip.data

        progress = authenticated_client.patch(
            f'{self.endpoint}{record_id}/', {'status': 'in_progress'}, format='json'
        )
        missing_date = authenticated_client.patch(
            f'{self.endpoint}{record_id}/', {'status': 'completed'}, format='json'
        )
        early_date = authenticated_client.patch(
            f'{self.endpoint}{record_id}/',
            {'status': 'completed', 'completed_date': '2026-11-30'}, format='json'
        )
        assert progress.status_code == 200
        assert missing_date.status_code == 400 and 'completed_date' in missing_date.data
        assert early_date.status_code == 400 and 'completed_date' in early_date.data

    def test_list_retrieve_search_and_status_asset_filters(
        self, authenticated_client, maintenance_asset, maintenance_category
    ):
        created = self.create_record(
            authenticated_client, maintenance_asset,
            issue_title='Battery replacement', vendor='Northstar Repairs'
        )
        maintenance_id = created.data['id']
        second_asset = Asset.objects.create(
            name='Office Monitor', category=maintenance_category, status='available'
        )
        second = self.create_record(
            authenticated_client, second_asset,
            issue_title='Panel repair', vendor='Display Works'
        )

        detail = authenticated_client.get(f'{self.endpoint}{maintenance_id}/')
        assert detail.status_code == 200
        for term in (
            maintenance_asset.asset_tag,
            maintenance_asset.name,
            'Battery replacement',
            'Northstar Repairs',
        ):
            response = authenticated_client.get(self.endpoint, {'search': term})
            assert response.status_code == 200
            assert maintenance_id in [row['id'] for row in response.data]

        by_asset = authenticated_client.get(self.endpoint, {'asset': second_asset.id})
        by_status = authenticated_client.get(self.endpoint, {'status': 'open'})
        assert [row['id'] for row in by_asset.data] == [second.data['id']]
        assert {row['id'] for row in by_status.data} == {maintenance_id, second.data['id']}

        complete = authenticated_client.patch(
            f'{self.endpoint}{second.data["id"]}/',
            {'status': 'in_progress'}, format='json'
        )
        assert complete.status_code == 200
        complete = authenticated_client.patch(
            f'{self.endpoint}{second.data["id"]}/',
            {'status': 'completed', 'completed_date': '2026-12-06'}, format='json'
        )
        assert complete.status_code == 200
        completed_filter = authenticated_client.get(self.endpoint, {'status': 'completed'})
        assert [row['id'] for row in completed_filter.data] == [second.data['id']]

    def test_delete_is_not_allowed_and_preserves_history(
        self, authenticated_client, maintenance_asset
    ):
        created = self.create_record(authenticated_client, maintenance_asset)
        record_id = created.data['id']

        response = authenticated_client.delete(f'{self.endpoint}{record_id}/')

        assert response.status_code == 405
        assert AssetMaintenance.objects.filter(pk=record_id).exists()


class TestAssetMaintenanceDjangoAPI(APITestCase):
    endpoint = '/api/maintenance/'

    def setUp(self):
        user = get_user_model().objects.create_user(
            email='maintenance-django-test@example.com',
            password='TestPass@123'
        )
        self.client.force_authenticate(user=user)
        self.category = AssetCategory.objects.create(
            name='Django Maintenance Devices', code='DMT'
        )
        self.asset = Asset.objects.create(
            name='Django Maintenance Laptop',
            category=self.category,
            status='available'
        )

    def payload(self, **overrides):
        data = {
            'asset': self.asset.id,
            'issue_title': 'Fan replacement',
            'reported_date': '2026-12-01',
            'description': 'Overheating',
            'status': 'open',
            'vendor': 'Repair Partner',
            'cost': '125.50',
            'completed_date': None,
            'notes': 'Urgent',
        }
        data.update(overrides)
        return data

    def create_record(self, **overrides):
        return self.client.post(self.endpoint, self.payload(**overrides), format='json')

    def create_completed_record(self):
        created = self.create_record()
        self.assertEqual(created.status_code, 201)
        record_id = created.data['id']
        progress = self.client.patch(
            f'{self.endpoint}{record_id}/', {'status': 'in_progress'}, format='json'
        )
        self.assertEqual(progress.status_code, 200)
        completed = self.client.patch(
            f'{self.endpoint}{record_id}/',
            {'status': 'completed', 'completed_date': '2026-12-05'}, format='json'
        )
        self.assertEqual(completed.status_code, 200)
        return record_id

    def test_in_progress_cannot_transition_back_to_open(self):
        created = self.create_record()
        record_id = created.data['id']
        progress = self.client.patch(
            f'{self.endpoint}{record_id}/', {'status': 'in_progress'}, format='json'
        )
        backwards = self.client.patch(
            f'{self.endpoint}{record_id}/', {'status': 'open'}, format='json'
        )

        self.assertEqual(progress.status_code, 200)
        self.assertEqual(backwards.status_code, 400)
        self.assertIn('status', backwards.data)

    def test_completed_record_cannot_be_updated_with_put(self):
        record_id = self.create_completed_record()

        response = self.client.put(
            f'{self.endpoint}{record_id}/',
            self.payload(status='completed', completed_date='2026-12-05'),
            format='json'
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn('status', response.data)
        self.assertEqual(
            self.client.get(f'{self.endpoint}{record_id}/').data['status'],
            'completed'
        )

    def test_reported_date_is_required_on_creation(self):
        data = self.payload()
        data.pop('reported_date')
        response = self.client.post(self.endpoint, data, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('reported_date', response.data)

    def test_invalid_reported_date_format_is_rejected(self):
        response = self.create_record(reported_date='not-a-date')
        self.assertEqual(response.status_code, 400)
        self.assertIn('reported_date', response.data)

    def test_completion_date_is_rejected_before_completed_status(self):
        created = self.create_record()
        record_id = created.data['id']
        progress = self.client.patch(
            f'{self.endpoint}{record_id}/', {'status': 'in_progress'}, format='json'
        )
        premature_date = self.client.patch(
            f'{self.endpoint}{record_id}/',
            {'completed_date': '2026-12-04'}, format='json'
        )

        self.assertEqual(progress.status_code, 200)
        self.assertEqual(premature_date.status_code, 400)
        self.assertIn('completed_date', premature_date.data)
        self.assertIn('only be set when maintenance is completed', str(premature_date.data))

    def test_put_updates_an_active_record_with_valid_values(self):
        created = self.create_record()
        record_id = created.data['id']
        valid_update = self.payload(
            issue_title='  Keyboard replacement  ',
            description='  Updated issue  ',
            reported_date='2026-12-02',
            vendor='  New Repair Partner  ',
            cost='200.00',
            notes='  Updated notes  ',
        )

        response = self.client.put(
            f'{self.endpoint}{record_id}/', valid_update, format='json'
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['issue_title'], 'Keyboard replacement')
        self.assertEqual(response.data['description'], 'Updated issue')
        self.assertEqual(response.data['reported_date'], '2026-12-02')
        self.assertEqual(response.data['vendor'], 'New Repair Partner')
        self.assertEqual(response.data['cost'], '200.00')
        self.assertEqual(response.data['notes'], 'Updated notes')
        self.assertEqual(response.data['status'], 'open')

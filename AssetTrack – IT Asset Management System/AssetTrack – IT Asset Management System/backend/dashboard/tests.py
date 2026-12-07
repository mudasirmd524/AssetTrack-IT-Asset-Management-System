import pytest
from datetime import timedelta
from django.utils import timezone
from rest_framework.test import APIClient

from assets.models import Asset, AssetCategory
from employees.models import Department, Designation, Employee


@pytest.fixture
def authenticated_client(django_user_model):
    user = django_user_model.objects.create_user(
        email='dashboard@example.com', password='TestPass@123'
    )
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.mark.django_db
class TestDashboardOverviewAPI:
    def test_returns_active_asset_counts_by_lifecycle_status(self, authenticated_client):
        category = AssetCategory.objects.create(name='Dashboard Devices', code='DASH')
        for index, lifecycle_status in enumerate([
            'available', 'allocated', 'under_maintenance', 'retired', 'lost'
        ]):
            Asset.objects.create(
                category=category,
                name=f'Active Asset {index}',
                status=lifecycle_status,
            )
        Asset.objects.create(
            category=category,
            name='Inactive Available Asset',
            status='available',
            is_active=False,
        )

        response = authenticated_client.get('/api/dashboard/overview/')

        assert response.status_code == 200
        assert response.data == {
            'total_assets': 5,
            'available_assets': 1,
            'assigned_assets': 1,
            'under_maintenance_assets': 1,
        }

    def test_requires_authentication(self):
        response = APIClient().get('/api/dashboard/overview/')

        assert response.status_code == 401


@pytest.mark.django_db
class TestDashboardOrganizationAPI:
    def test_counts_active_employees_and_departments_only(self, authenticated_client):
        active_department = Department.objects.create(name='Active Department', code='ACT')
        second_department = Department.objects.create(name='Second Department', code='SEC')
        inactive_department = Department.objects.create(
            name='Inactive Department', code='INA', is_active=False
        )
        designation = Designation.objects.create(
            department=active_department, name='Analyst', code='AN'
        )
        for index in range(2):
            Employee.objects.create(
                employee_id=f'ACTIVE{index}', first_name='Active', last_name='Employee',
                email=f'active{index}@example.com', department=active_department,
                designation=designation, joining_date='2025-01-01'
            )
        Employee.objects.create(
            employee_id='INACTIVE', first_name='Inactive', last_name='Employee',
            email='inactive@example.com', department=inactive_department,
            designation=Designation.objects.create(
                department=inactive_department, name='Manager', code='MG'
            ), joining_date='2025-01-01', is_active=False
        )

        response = authenticated_client.get('/api/dashboard/organization/')

        assert response.status_code == 200
        assert response.data == {'total_employees': 2, 'total_departments': 2}

    def test_requires_authentication(self):
        response = APIClient().get('/api/dashboard/organization/')

        assert response.status_code == 401


@pytest.mark.django_db
class TestDashboardAssetDistributionAPI:
    def test_returns_all_statuses_in_order_and_excludes_inactive_assets(self, authenticated_client):
        category = AssetCategory.objects.create(name='Distribution Devices', code='DIST')
        for index, lifecycle_status in enumerate([
            'available', 'available', 'allocated', 'under_maintenance'
        ]):
            Asset.objects.create(
                category=category, name=f'Active Distribution Asset {index}',
                status=lifecycle_status
            )
        Asset.objects.create(
            category=category, name='Inactive Lost Asset', status='lost', is_active=False
        )

        response = authenticated_client.get('/api/dashboard/asset-distribution/')

        assert response.status_code == 200
        assert response.data == {
            'total_assets': 4,
            'distribution': [
                {'status': 'available', 'count': 2, 'percentage': 50.0},
                {'status': 'allocated', 'count': 1, 'percentage': 25.0},
                {'status': 'under_maintenance', 'count': 1, 'percentage': 25.0},
                {'status': 'retired', 'count': 0, 'percentage': 0.0},
                {'status': 'lost', 'count': 0, 'percentage': 0.0},
            ],
        }

    def test_returns_zero_percentages_when_no_active_assets_exist(self, authenticated_client):
        category = AssetCategory.objects.create(name='Inactive Devices', code='INACT')
        Asset.objects.create(
            category=category, name='Inactive Asset', status='available', is_active=False
        )

        response = authenticated_client.get('/api/dashboard/asset-distribution/')

        assert response.status_code == 200
        assert response.data['total_assets'] == 0
        assert response.data['distribution'] == [
            {'status': status, 'count': 0, 'percentage': 0}
            for status, _ in Asset.STATUS_CHOICES
        ]

    def test_requires_authentication(self):
        response = APIClient().get('/api/dashboard/asset-distribution/')

        assert response.status_code == 401


@pytest.mark.django_db
class TestDashboardRecentAssetsAPI:
    def test_returns_only_active_assets_and_serializes_category_name(self, authenticated_client):
        category = AssetCategory.objects.create(name='Recent Computers', code='REC')
        Asset.objects.create(category=category, name='Visible Asset', brand='Acme', model='A1')
        Asset.objects.create(
            category=category, name='Inactive Asset', is_active=False
        )

        response = authenticated_client.get('/api/dashboard/recent-assets/')

        assert response.status_code == 200
        assert response.data['count'] == 1
        result = response.data['results'][0]
        assert result == {
            'id': result['id'],
            'asset_tag': result['asset_tag'],
            'name': 'Visible Asset',
            'category': 'Recent Computers',
            'brand': 'Acme',
            'model': 'A1',
            'purchase_date': None,
            'status': 'available',
        }
        assert 'created_at' not in result

    def test_default_page_size_and_all_active_records_are_reachable(self, authenticated_client):
        category = AssetCategory.objects.create(name='Paged Assets', code='PAGE')
        Asset.objects.bulk_create([
            Asset(category=category, name=f'Paged Asset {index}')
            for index in range(23)
        ])

        first = authenticated_client.get('/api/dashboard/recent-assets/')
        second = authenticated_client.get('/api/dashboard/recent-assets/?page=2')
        third = authenticated_client.get('/api/dashboard/recent-assets/?page=3')

        assert first.data['count'] == 23
        assert len(first.data['results']) == 10
        assert len(second.data['results']) == 10
        assert len(third.data['results']) == 3
        all_ids = [row['id'] for page in (first, second, third) for row in page.data['results']]
        assert len(all_ids) == len(set(all_ids)) == 23
        assert first.data['next'] is not None
        assert first.data['previous'] is None

    def test_newest_assets_are_first(self, authenticated_client):
        category = AssetCategory.objects.create(name='Ordered Assets', code='ORD')
        assets = [
            Asset.objects.create(category=category, name=f'Ordered {index}')
            for index in range(3)
        ]
        base_time = timezone.now()
        for index, asset in enumerate(assets):
            Asset.objects.filter(pk=asset.pk).update(
                created_at=base_time + timedelta(minutes=index)
            )

        response = authenticated_client.get('/api/dashboard/recent-assets/')

        assert [row['id'] for row in response.data['results']] == [
            assets[2].id, assets[1].id, assets[0].id
        ]

    def test_page_size_is_capped_at_fifty(self, authenticated_client):
        category = AssetCategory.objects.create(name='Maximum Page Assets', code='MAXP')
        Asset.objects.bulk_create([
            Asset(category=category, name=f'Maximum Asset {index}')
            for index in range(55)
        ])

        response = authenticated_client.get('/api/dashboard/recent-assets/?page_size=500')

        assert response.data['count'] == 55
        assert len(response.data['results']) == 50
        assert response.data['next'] is not None

    def test_empty_result_has_standard_pagination_shape(self, authenticated_client):
        response = authenticated_client.get('/api/dashboard/recent-assets/')

        assert response.status_code == 200
        assert response.data == {'count': 0, 'next': None, 'previous': None, 'results': []}

    def test_requires_authentication(self):
        response = APIClient().get('/api/dashboard/recent-assets/')

        assert response.status_code == 401

from datetime import date, timedelta

import pytest
from rest_framework.test import APIClient

from assets.models import Asset, AssetAllocation, AssetCategory
from employees.models import Department, Designation, Employee


@pytest.fixture
def authenticated_client(django_user_model):
    user = django_user_model.objects.create_user(
        email='assetadmin@example.com',
        password='TestPass@123'
    )
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def category():
    return AssetCategory.objects.create(name='Computer', code='COMP')


@pytest.fixture
def asset(category):
    return Asset.objects.create(
        name='Office Laptop',
        category=category,
        brand='Lenovo',
        model='ThinkPad T14',
        serial_number='SERIAL-001',
        purchase_date='2025-01-10',
        purchase_cost='1200.00',
        vendor='Supplier Ltd',
        invoice_number='INV-1',
        warranty_start_date='2025-01-10',
        warranty_end_date='2027-01-10',
        status='available'
    )


def asset_payload(category, **overrides):
    payload = {
        'name': 'Office Laptop',
        'category': category.id,
        'brand': 'Lenovo',
        'model': 'ThinkPad T14',
        'serial_number': 'SERIAL-NEW',
        'purchase_date': '2025-01-10',
        'purchase_cost': '1200.00',
        'vendor': 'Supplier Ltd',
        'invoice_number': 'INV-2',
        'warranty_start_date': '2025-01-10',
        'warranty_end_date': '2027-01-10',
        'description': 'For office use',
        'status': 'available',
        'is_active': True,
    }
    payload.update(overrides)
    return payload


@pytest.fixture
def allocation_employee():
    department = Department.objects.create(name='Allocation Team', code='ALLOCT')
    designation = Designation.objects.create(
        department=department, name='Asset Custodian', code='CUST'
    )
    return Employee.objects.create(
        employee_id='ALC001', first_name='Ari', last_name='Patel',
        email='ari.allocation@example.com', department=department,
        designation=designation, joining_date='2025-01-01'
    )


@pytest.fixture
def allocatable_asset(category):
    return Asset.objects.create(
        name='Allocation Laptop', category=category, status='available'
    )


@pytest.mark.django_db
class TestAssetCategoryAPI:
    def test_create_list_retrieve_and_update_category(
        self, authenticated_client
    ):
        response = authenticated_client.post(
            '/api/asset-categories/',
            {'name': '  Monitor  ', 'code': '  DISP  ', 'description': ' screens '},
            format='json'
        )
        assert response.status_code == 201
        category_id = response.data['id']
        assert response.data['name'] == 'Monitor'
        assert response.data['code'] == 'DISP'
        assert response.data['description'] == 'screens'

        list_response = authenticated_client.get('/api/asset-categories/?status=all')
        assert category_id in [row['id'] for row in list_response.data]
        detail_response = authenticated_client.get(f'/api/asset-categories/{category_id}/')
        assert detail_response.status_code == 200
        update_response = authenticated_client.patch(
            f'/api/asset-categories/{category_id}/', {'name': 'Displays'}, format='json'
        )
        assert update_response.status_code == 200
        assert update_response.data['name'] == 'Displays'

    def test_duplicate_name_and_code_include_inactive_categories(self, authenticated_client):
        AssetCategory.objects.create(
            name='Archived Devices', code='ARCH', is_active=False
        )
        name_response = authenticated_client.post(
            '/api/asset-categories/',
            {'name': ' archived devices ', 'code': 'ARCH2'},
            format='json'
        )
        code_response = authenticated_client.post(
            '/api/asset-categories/',
            {'name': 'Different', 'code': ' arch '},
            format='json'
        )
        assert name_response.status_code == 400
        assert 'name' in name_response.data
        assert code_response.status_code == 400
        assert 'code' in code_response.data

    def test_editing_category_excludes_itself_from_duplicate_checks(
        self, authenticated_client, category
    ):
        response = authenticated_client.patch(
            f'/api/asset-categories/{category.id}/',
            {'name': ' computer ', 'code': ' comp '}, format='json'
        )
        assert response.status_code == 200
        assert response.data['name'] == 'computer'

    def test_category_soft_delete_restore_and_status_filters(
        self, authenticated_client
    ):
        active = AssetCategory.objects.create(name='Active', code='ACT')
        inactive = AssetCategory.objects.create(
            name='Inactive', code='INACT', is_active=False
        )
        delete_response = authenticated_client.delete(
            f'/api/asset-categories/{active.id}/'
        )
        assert delete_response.status_code == 200
        active.refresh_from_db()
        assert active.is_active is False
        assert AssetCategory.objects.filter(pk=active.pk).exists()

        restore_response = authenticated_client.patch(
            f'/api/asset-categories/{active.id}/', {'is_active': True}, format='json'
        )
        assert restore_response.status_code == 200
        active.refresh_from_db()
        assert active.is_active is True

        assert [row['id'] for row in authenticated_client.get(
            '/api/asset-categories/?status=active'
        ).data] == [active.id]
        assert [row['id'] for row in authenticated_client.get(
            '/api/asset-categories/?status=inactive'
        ).data] == [inactive.id]
        assert {row['id'] for row in authenticated_client.get(
            '/api/asset-categories/?status=all'
        ).data} == {active.id, inactive.id}

    def test_category_search_matches_name_and_code(self, authenticated_client, category):
        for term in (category.name, category.code):
            response = authenticated_client.get(
                '/api/asset-categories/', {'status': 'all', 'search': term}
            )
            assert response.status_code == 200
            assert category.id in [row['id'] for row in response.data]


@pytest.mark.django_db
class TestAssetAPI:
    def test_create_asset_generates_read_only_asset_tag(
        self, authenticated_client, category
    ):
        payload = asset_payload(category, asset_tag='CLIENT-TAG')
        response = authenticated_client.post('/api/assets/', payload, format='json')
        assert response.status_code == 201
        assert response.data['asset_tag'].startswith('AST-')
        assert response.data['asset_tag'] != 'CLIENT-TAG'
        created = Asset.objects.get(pk=response.data['id'])
        assert created.asset_tag == response.data['asset_tag']

    def test_list_retrieve_and_update_asset(
        self, authenticated_client, asset
    ):
        list_response = authenticated_client.get('/api/assets/?status=all')
        assert asset.id in [row['id'] for row in list_response.data]
        detail_response = authenticated_client.get(f'/api/assets/{asset.id}/')
        assert detail_response.status_code == 200
        response = authenticated_client.patch(
            f'/api/assets/{asset.id}/', {'name': 'Updated Laptop'}, format='json'
        )
        assert response.status_code == 200
        assert response.data['name'] == 'Updated Laptop'

    def test_duplicate_serial_number_including_inactive_and_update_exclusion(
        self, authenticated_client, category, asset
    ):
        asset.is_active = False
        asset.save(update_fields=['is_active'])
        duplicate_response = authenticated_client.post(
            '/api/assets/', asset_payload(category, serial_number=asset.serial_number),
            format='json'
        )
        assert duplicate_response.status_code == 400
        assert 'serial_number' in duplicate_response.data

        asset.is_active = True
        asset.save(update_fields=['is_active'])
        update_response = authenticated_client.patch(
            f'/api/assets/{asset.id}/', {'serial_number': asset.serial_number},
            format='json'
        )
        assert update_response.status_code == 200

    def test_inactive_category_rejected_on_create_and_update(
        self, authenticated_client, category, asset
    ):
        category.is_active = False
        category.save(update_fields=['is_active'])
        create_response = authenticated_client.post(
            '/api/assets/', asset_payload(category), format='json'
        )
        update_response = authenticated_client.patch(
            f'/api/assets/{asset.id}/', {'name': 'Updated'}, format='json'
        )
        assert create_response.status_code == 400
        assert 'category' in create_response.data
        assert update_response.status_code == 400
        assert 'category' in update_response.data

    def test_rejects_negative_cost_future_purchase_date_and_bad_warranty_range(
        self, authenticated_client, category
    ):
        negative = authenticated_client.post(
            '/api/assets/', asset_payload(category, purchase_cost='-1.00'), format='json'
        )
        future = authenticated_client.post(
            '/api/assets/',
            asset_payload(category, serial_number='FUTURE',
                          purchase_date=(date.today() + timedelta(days=1)).isoformat()),
            format='json'
        )
        warranty = authenticated_client.post(
            '/api/assets/', asset_payload(
                category, serial_number='WARRANTY',
                warranty_start_date='2026-12-01', warranty_end_date='2026-11-30'
            ), format='json'
        )
        assert negative.status_code == 400 and 'purchase_cost' in negative.data
        assert future.status_code == 400 and 'purchase_date' in future.data
        assert warranty.status_code == 400 and 'warranty_end_date' in warranty.data

    def test_asset_soft_delete_restore_and_activity_filters(
        self, authenticated_client, category
    ):
        active = Asset.objects.create(name='Active Asset', category=category)
        inactive = Asset.objects.create(
            name='Inactive Asset', category=category, is_active=False
        )
        response = authenticated_client.delete(f'/api/assets/{active.id}/')
        assert response.status_code == 200
        active.refresh_from_db()
        assert active.is_active is False
        assert Asset.objects.filter(pk=active.pk).exists()

        restore = authenticated_client.patch(
            f'/api/assets/{active.id}/', {'is_active': True}, format='json'
        )
        assert restore.status_code == 200
        assert [row['id'] for row in authenticated_client.get(
            '/api/assets/?status=active'
        ).data] == [active.id]
        assert [row['id'] for row in authenticated_client.get(
            '/api/assets/?status=inactive'
        ).data] == [inactive.id]
        assert {row['id'] for row in authenticated_client.get(
            '/api/assets/?status=all'
        ).data} == {active.id, inactive.id}

    def test_status_category_and_search_filters(self, authenticated_client, category):
        asset = Asset.objects.create(
            name='Portable Workstation', category=category,
            brand='Acme', model='Road 8', serial_number='SEARCH-8',
            status='under_maintenance'
        )
        for term in (
            asset.asset_tag, asset.name, asset.serial_number,
            asset.brand, asset.model, category.name
        ):
            response = authenticated_client.get(
                '/api/assets/', {'status': 'all', 'search': term}
            )
            assert response.status_code == 200
            assert asset.id in [row['id'] for row in response.data]

        lifecycle = authenticated_client.get('/api/assets/?status=under_maintenance')
        assert [row['id'] for row in lifecycle.data] == [asset.id]
        category_filter = authenticated_client.get(
            '/api/assets/', {'status': 'all', 'category': category.id}
        )
        assert asset.id in [row['id'] for row in category_filter.data]

    def test_restore_revalidates_inactive_category(self, authenticated_client, asset, category):
        asset.is_active = False
        asset.save(update_fields=['is_active'])
        category.is_active = False
        category.save(update_fields=['is_active'])
        response = authenticated_client.patch(
            f'/api/assets/{asset.id}/', {'is_active': True}, format='json'
        )
        assert response.status_code == 400
        assert 'category' in response.data


@pytest.mark.django_db
class TestAssetAllocationAPI:
    endpoint = '/api/allocations/'

    def allocation_payload(self, asset, employee, **overrides):
        payload = {
            'asset': asset.id,
            'employee': employee.id,
            'assigned_date': '2026-01-10',
            'expected_return_date': '2026-02-10',
            'notes': '  Laptop issued for project  '
        }
        payload.update(overrides)
        return payload

    def test_create_allocation_sets_asset_status_and_trims_notes(
        self, authenticated_client, allocatable_asset, allocation_employee
    ):
        response = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee),
            format='json'
        )
        assert response.status_code == 201
        assert response.data['status'] == 'allocated'
        assert response.data['asset_tag'] == allocatable_asset.asset_tag
        assert response.data['employee_id'] == allocation_employee.employee_id
        assert response.data['notes'] == 'Laptop issued for project'
        allocatable_asset.refresh_from_db()
        assert allocatable_asset.status == 'allocated'

    def test_rejects_already_allocated_or_inactive_asset(
        self, authenticated_client, allocatable_asset, allocation_employee
    ):
        first = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee),
            format='json'
        )
        assert first.status_code == 201
        duplicate = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee),
            format='json'
        )
        assert duplicate.status_code == 400
        assert 'asset' in duplicate.data

        inactive_asset = Asset.objects.create(
            name='Inactive Equipment', category=allocatable_asset.category,
            status='available', is_active=False
        )
        inactive = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(inactive_asset, allocation_employee),
            format='json'
        )
        assert inactive.status_code == 400
        assert 'asset' in inactive.data

    def test_rejects_inactive_employee_and_invalid_expected_return_date(
        self, authenticated_client, allocatable_asset, allocation_employee
    ):
        allocation_employee.is_active = False
        allocation_employee.save(update_fields=['is_active'])
        inactive_employee = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee),
            format='json'
        )
        assert inactive_employee.status_code == 400
        assert 'employee' in inactive_employee.data

        allocation_employee.is_active = True
        allocation_employee.save(update_fields=['is_active'])
        invalid_date = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(
                allocatable_asset, allocation_employee,
                expected_return_date='2026-01-09'
            ),
            format='json'
        )
        assert invalid_date.status_code == 400
        assert 'expected_return_date' in invalid_date.data

    def test_return_updates_allocation_and_asset_and_blocks_second_return(
        self, authenticated_client, allocatable_asset, allocation_employee
    ):
        create = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee),
            format='json'
        )
        allocation_id = create.data['id']
        response = authenticated_client.post(
            f'{self.endpoint}{allocation_id}/return/',
            {'returned_date': '2026-02-01', 'notes': '  Returned in good condition  '},
            format='json'
        )
        assert response.status_code == 200
        assert response.data['status'] == 'returned'
        assert response.data['returned_date'] == '2026-02-01'
        assert response.data['notes'].endswith('Return notes: Returned in good condition')
        allocatable_asset.refresh_from_db()
        assert allocatable_asset.status == 'available'

        duplicate_return = authenticated_client.post(
            f'{self.endpoint}{allocation_id}/return/',
            {'returned_date': '2026-02-02'},
            format='json'
        )
        assert duplicate_return.status_code == 400
        assert 'status' in duplicate_return.data

        reallocation = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee,
                                    assigned_date='2026-02-02'),
            format='json'
        )
        assert reallocation.status_code == 201

    def test_rejects_return_date_before_assignment(
        self, authenticated_client, allocatable_asset, allocation_employee
    ):
        created = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee),
            format='json'
        )
        response = authenticated_client.post(
            f"{self.endpoint}{created.data['id']}/return/",
            {'returned_date': '2026-01-09'},
            format='json'
        )
        assert response.status_code == 400
        assert 'returned_date' in response.data

    def test_list_retrieve_search_and_filters(
        self, authenticated_client, allocatable_asset, allocation_employee
    ):
        created = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee),
            format='json'
        )
        allocation_id = created.data['id']
        assert authenticated_client.get(f'{self.endpoint}{allocation_id}/').status_code == 200
        for term in (
            allocatable_asset.asset_tag, allocatable_asset.name,
            allocation_employee.employee_id, allocation_employee.first_name,
            allocation_employee.last_name
        ):
            response = authenticated_client.get(self.endpoint, {'search': term})
            assert response.status_code == 200
            assert allocation_id in [row['id'] for row in response.data]

        by_employee = authenticated_client.get(self.endpoint, {'employee': allocation_employee.id})
        by_asset = authenticated_client.get(self.endpoint, {'asset': allocatable_asset.id})
        by_status = authenticated_client.get(self.endpoint, {'status': 'allocated'})
        assert allocation_id in [row['id'] for row in by_employee.data]
        assert allocation_id in [row['id'] for row in by_asset.data]
        assert allocation_id in [row['id'] for row in by_status.data]

        patch = authenticated_client.patch(
            f'{self.endpoint}{allocation_id}/',
            {'expected_return_date': '2026-02-20', 'notes': 'Updated notes'},
            format='json'
        )
        assert patch.status_code == 200
        assert patch.data['asset_tag'] == allocatable_asset.asset_tag
        assert patch.data['expected_return_date'] == '2026-02-20'
        assert patch.data['notes'] == 'Updated notes'

    def test_database_constraint_prevents_duplicate_active_allocations(
        self, allocatable_asset, allocation_employee
    ):
        from django.db import IntegrityError, transaction

        AssetAllocation.objects.create(
            asset=allocatable_asset,
            employee=allocation_employee,
            assigned_date='2026-01-10',
            status='allocated'
        )
        with pytest.raises(IntegrityError):
            with transaction.atomic():
                AssetAllocation.objects.create(
                    asset=allocatable_asset,
                    employee=allocation_employee,
                    assigned_date='2026-01-11',
                    status='allocated'
                )

    def test_delete_does_not_remove_allocation_history(
        self, authenticated_client, allocatable_asset, allocation_employee
    ):
        created = authenticated_client.post(
            self.endpoint,
            self.allocation_payload(allocatable_asset, allocation_employee),
            format='json'
        )
        allocation_id = created.data['id']
        response = authenticated_client.delete(f'{self.endpoint}{allocation_id}/')
        assert response.status_code == 405
        assert AssetAllocation.objects.filter(pk=allocation_id).exists()

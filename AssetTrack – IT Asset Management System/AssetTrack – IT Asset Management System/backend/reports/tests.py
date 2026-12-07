import pytest
from rest_framework.test import APIClient

from assets.models import Asset, AssetAllocation, AssetCategory, AssetMaintenance
from employees.models import Department, Designation, Employee


@pytest.fixture
def authenticated_client(django_user_model):
    user = django_user_model.objects.create_user(
        email='reports@example.com', password='TestPass@123'
    )
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def active_category():
    return AssetCategory.objects.create(name='Report Laptops', code='RPT-LAP')


def make_asset(category, name, **overrides):
    return Asset.objects.create(category=category, name=name, **overrides)


def make_employee(department, employee_id='EMP-RPT-01', **overrides):
    designation = Designation.objects.create(
        department=department, name=f'Designation {employee_id}', code=employee_id
    )
    return Employee.objects.create(
        employee_id=employee_id,
        first_name='Riya',
        last_name='Shah',
        email=f'{employee_id.lower()}@example.com',
        department=department,
        designation=designation,
        joining_date='2024-01-01',
        **overrides,
    )


@pytest.mark.django_db
class TestAssetInventoryReportAPI:
    endpoint = '/api/reports/asset-inventory/'

    def test_returns_requested_fields_for_active_assets_and_categories(
        self, authenticated_client, active_category
    ):
        asset = make_asset(
            active_category,
            'Report Laptop',
            brand='Lenovo',
            model='T14',
            serial_number='RPT-001',
            purchase_date='2025-05-10',
            purchase_cost='1250.00',
            vendor='Office Supply Co',
            warranty_end_date='2027-05-10',
        )
        make_asset(active_category, 'Inactive Asset', is_active=False)
        inactive_category = AssetCategory.objects.create(
            name='Inactive Category', code='RPT-INA', is_active=False
        )
        make_asset(inactive_category, 'Hidden Category Asset')

        response = authenticated_client.get(self.endpoint)

        assert response.status_code == 200
        assert response.data['count'] == 1
        assert response.json()['results'] == [{
            'id': asset.id,
            'asset_tag': asset.asset_tag,
            'name': 'Report Laptop',
            'category': 'Report Laptops',
            'brand': 'Lenovo',
            'model': 'T14',
            'serial_number': 'RPT-001',
            'purchase_date': '2025-05-10',
            'purchase_cost': '1250.00',
            'vendor': 'Office Supply Co',
            'warranty_end_date': '2027-05-10',
            'status': 'available',
        }]

    def test_combines_all_filters_and_returns_matching_count(
        self, authenticated_client, active_category
    ):
        match = make_asset(
            active_category, 'ThinkPad Report', brand='Lenovo', status='allocated',
            purchase_date='2025-04-15', vendor='Acme Supply'
        )
        make_asset(
            active_category, 'Other Laptop', brand='Dell', status='available',
            purchase_date='2025-04-15', vendor='Acme Supply'
        )

        response = authenticated_client.get(self.endpoint, {
            'category': active_category.id,
            'brand': 'lenovo',
            'status': 'allocated',
            'purchase_date_from': '2025-04-01',
            'purchase_date_to': '2025-04-30',
            'vendor': 'ACME SUPPLY',
            'search': 'ThinkPad',
        })

        assert response.status_code == 200
        assert response.data['count'] == 1
        assert response.data['results'][0]['id'] == match.id

    def test_search_matches_asset_and_category_fields(
        self, authenticated_client, active_category
    ):
        asset = make_asset(
            active_category, 'Managed Device', brand='Contoso', model='Searchable Model',
            serial_number='SEARCH-123', vendor='Northwind'
        )

        for term in ['AST-', 'Managed', 'Report Laptops', 'Contoso', 'Searchable', 'SEARCH-123', 'Northwind']:
            response = authenticated_client.get(self.endpoint, {'search': term})
            assert response.status_code == 200
            assert response.data['count'] == 1, term
            assert response.data['results'][0]['id'] == asset.id

    def test_uses_server_side_pagination_and_reports_total_count(
        self, authenticated_client, active_category
    ):
        Asset.objects.bulk_create([
            Asset(category=active_category, name=f'Report Asset {index}')
            for index in range(23)
        ])

        first = authenticated_client.get(self.endpoint)
        second = authenticated_client.get(self.endpoint, {'page': 2})
        third = authenticated_client.get(self.endpoint, {'page': 3, 'page_size': 5})

        assert first.data['count'] == 23
        assert len(first.data['results']) == 10
        assert first.data['next'] is not None
        assert first.data['previous'] is None
        assert len(second.data['results']) == 10
        assert second.data['previous'] is not None
        assert len(third.data['results']) == 5

    def test_invalid_purchase_date_is_rejected(self, authenticated_client):
        response = authenticated_client.get(self.endpoint, {'purchase_date_from': 'not-a-date'})

        assert response.status_code == 400
        assert 'purchase_date_from' in response.data

    def test_purchase_date_range_with_from_after_to_is_rejected(self, authenticated_client):
        response = authenticated_client.get(self.endpoint, {
            'purchase_date_from': '2025-05-01',
            'purchase_date_to': '2025-04-30',
        })

        assert response.status_code == 400
        assert 'purchase_date_to' in response.data

    def test_invalid_lifecycle_status_is_rejected(self, authenticated_client):
        response = authenticated_client.get(self.endpoint, {'status': 'unknown'})

        assert response.status_code == 400
        assert 'status' in response.data

    def test_requires_authentication(self):
        response = APIClient().get(self.endpoint)

        assert response.status_code == 401


@pytest.mark.django_db
class TestAllocationReportAPI:
    endpoint = '/api/reports/allocation/'

    def test_includes_returned_history_and_required_related_fields(self, authenticated_client, active_category):
        department = Department.objects.create(name='Report Operations', code='RPT-OPS')
        employee = make_employee(department)
        asset = make_asset(active_category, 'Allocated Report Laptop')
        allocation = AssetAllocation.objects.create(
            asset=asset, employee=employee, assigned_date='2025-01-10',
            expected_return_date='2025-02-10', returned_date='2025-02-05',
            status='returned', notes='Returned in good condition'
        )

        response = authenticated_client.get(self.endpoint)

        assert response.status_code == 200
        assert response.data['count'] == 1
        assert response.json()['results'][0] == {
            'id': allocation.id,
            'asset_tag': asset.asset_tag,
            'asset_name': asset.name,
            'employee_id': employee.employee_id,
            'employee_name': 'Riya Shah',
            'department': department.name,
            'designation': employee.designation.name,
            'assigned_date': '2025-01-10',
            'expected_return_date': '2025-02-10',
            'returned_date': '2025-02-05',
            'status': 'returned',
            'notes': 'Returned in good condition',
        }

    def test_filters_active_related_history_with_all_supported_filters(self, authenticated_client, active_category):
        department = Department.objects.create(name='Filtered Ops', code='FLT-OPS')
        employee = make_employee(department, employee_id='EMP-FILTER')
        asset = make_asset(active_category, 'Filtered Asset')
        matching = AssetAllocation.objects.create(
            asset=asset, employee=employee, assigned_date='2025-03-01',
            expected_return_date='2025-03-20', returned_date='2025-03-15',
            status='returned', notes='matching history'
        )
        other_asset = make_asset(active_category, 'Other Filtered Asset')
        AssetAllocation.objects.create(
            asset=other_asset, employee=employee, assigned_date='2025-03-01',
            expected_return_date='2025-03-20', returned_date='2025-03-15', status='allocated'
        )

        response = authenticated_client.get(self.endpoint, {
            'employee_id': 'emp-filter', 'department_id': department.id,
            'asset_id': asset.id, 'status': 'returned',
            'assigned_date_from': '2025-02-28', 'assigned_date_to': '2025-03-02',
            'expected_return_date': '2025-03-20',
            'returned_date_from': '2025-03-14', 'returned_date_to': '2025-03-16',
            'search': 'matching history',
        })

        assert response.status_code == 200
        assert response.data['count'] == 1
        assert response.data['results'][0]['id'] == matching.id

    def test_excludes_records_with_inactive_employee_department_or_asset(self, authenticated_client, active_category):
        active_department = Department.objects.create(name='Active Report Dept', code='ARD')
        active_employee = make_employee(active_department, employee_id='EMP-ACTIVE')
        inactive_department = Department.objects.create(
            name='Inactive Report Dept', code='IRD', is_active=False
        )
        inactive_department_employee = make_employee(inactive_department, employee_id='EMP-INDEPT')
        inactive_employee = make_employee(active_department, employee_id='EMP-INACTIVE', is_active=False)
        inactive_designation_employee = make_employee(
            active_department, employee_id='EMP-INDESIGNATION'
        )
        inactive_designation_employee.designation.is_active = False
        inactive_designation_employee.designation.save(update_fields=['is_active'])
        assets = [
            make_asset(active_category, 'Active Allocation Asset'),
            make_asset(active_category, 'Inactive Employee Asset'),
            make_asset(active_category, 'Inactive Department Asset'),
            make_asset(active_category, 'Inactive Asset', is_active=False),
            make_asset(active_category, 'Inactive Designation Asset'),
        ]
        for asset, employee in zip(assets, [
            active_employee, inactive_employee, inactive_department_employee,
            active_employee, inactive_designation_employee,
        ]):
            AssetAllocation.objects.create(asset=asset, employee=employee, assigned_date='2025-01-01')

        response = authenticated_client.get(self.endpoint)

        assert response.data['count'] == 1
        assert response.data['results'][0]['asset_name'] == 'Active Allocation Asset'

    def test_rejects_invalid_and_reversed_date_filters(self, authenticated_client):
        invalid = authenticated_client.get(self.endpoint, {'assigned_date_from': 'bad-date'})
        reversed_range = authenticated_client.get(self.endpoint, {
            'returned_date_from': '2025-05-02', 'returned_date_to': '2025-05-01'
        })
        assert invalid.status_code == 400
        assert 'assigned_date_from' in invalid.data
        assert reversed_range.status_code == 400
        assert 'returned_date_to' in reversed_range.data

    def test_paginates_all_allocation_history_after_filters(self, authenticated_client, active_category):
        department = Department.objects.create(name='Paged Allocation Dept', code='PAD')
        employee = make_employee(department, employee_id='EMP-PAGED')
        for index in range(12):
            asset = make_asset(active_category, f'Paged Allocation Asset {index}')
            AssetAllocation.objects.create(
                asset=asset, employee=employee, assigned_date='2025-01-01', status='returned'
            )

        first = authenticated_client.get(self.endpoint)
        second = authenticated_client.get(self.endpoint, {'page': 2})

        assert first.data['count'] == 12
        assert len(first.data['results']) == 10
        assert len(second.data['results']) == 2


@pytest.mark.django_db
class TestMaintenanceReportAPI:
    endpoint = '/api/reports/maintenance/'

    def test_returns_maintenance_history_and_required_fields(self, authenticated_client, active_category):
        asset = make_asset(active_category, 'Maintenance Report Asset')
        record = AssetMaintenance.objects.create(
            asset=asset, issue_title='Screen repair', description='Panel replacement',
            reported_date='2025-04-01', status='completed', vendor='Repair Co',
            cost='250.00', completed_date='2025-04-05', notes='Completed'
        )

        response = authenticated_client.get(self.endpoint)

        assert response.status_code == 200
        assert response.data['count'] == 1
        assert response.json()['results'][0] == {
            'maintenance_id': record.id,
            'asset_tag': asset.asset_tag,
            'asset_name': asset.name,
            'category': active_category.name,
            'issue_title': 'Screen repair',
            'description': 'Panel replacement',
            'reported_date': '2025-04-01',
            'maintenance_status': 'completed',
            'vendor': 'Repair Co',
            'cost': '250.00',
            'completed_date': '2025-04-05',
            'notes': 'Completed',
        }

    def test_combines_maintenance_filters_and_search(self, authenticated_client, active_category):
        asset = make_asset(active_category, 'Filtered Maintenance Asset')
        matching = AssetMaintenance.objects.create(
            asset=asset, issue_title='Fan replacement', description='Searchable repair',
            reported_date='2025-06-10', status='completed', vendor='Repair Vendor',
            cost='125.50', completed_date='2025-06-12'
        )
        AssetMaintenance.objects.create(
            asset=asset, issue_title='Other issue', reported_date='2025-06-10', status='open',
            vendor='Other Vendor', cost='400.00'
        )

        response = authenticated_client.get(self.endpoint, {
            'asset_id': asset.id, 'status': 'completed', 'vendor': 'repair vendor',
            'reported_date_from': '2025-06-01', 'reported_date_to': '2025-06-30',
            'completed_date_from': '2025-06-11', 'completed_date_to': '2025-06-13',
            'cost_from': '100', 'cost_to': '200', 'search': 'Fan replacement',
        })

        assert response.status_code == 200
        assert response.data['count'] == 1
        assert response.data['results'][0]['maintenance_id'] == matching.id

    def test_excludes_inactive_assets_and_categories_but_keeps_all_history(self, authenticated_client, active_category):
        active_asset = make_asset(active_category, 'Active Maintenance Asset')
        AssetMaintenance.objects.create(
            asset=active_asset, issue_title='First repair', reported_date='2025-01-01'
        )
        AssetMaintenance.objects.create(
            asset=active_asset, issue_title='Second repair', reported_date='2025-02-01'
        )
        inactive_asset = make_asset(active_category, 'Inactive Maintenance Asset', is_active=False)
        AssetMaintenance.objects.create(
            asset=inactive_asset, issue_title='Hidden asset repair', reported_date='2025-02-01'
        )
        inactive_category = AssetCategory.objects.create(
            name='Inactive Maintenance Category', code='IMC', is_active=False
        )
        inactive_category_asset = make_asset(inactive_category, 'Inactive category asset')
        AssetMaintenance.objects.create(
            asset=inactive_category_asset, issue_title='Hidden category repair', reported_date='2025-02-01'
        )

        response = authenticated_client.get(self.endpoint)

        assert response.data['count'] == 2
        assert {row['issue_title'] for row in response.data['results']} == {'First repair', 'Second repair'}

    def test_rejects_invalid_date_ranges_and_cost_filters(self, authenticated_client):
        date_response = authenticated_client.get(self.endpoint, {
            'completed_date_from': '2025-05-02', 'completed_date_to': '2025-05-01'
        })
        invalid_cost = authenticated_client.get(self.endpoint, {'cost_from': 'not-a-number'})
        reversed_cost = authenticated_client.get(self.endpoint, {'cost_from': '20', 'cost_to': '10'})

        assert date_response.status_code == 400
        assert 'completed_date_to' in date_response.data
        assert invalid_cost.status_code == 400
        assert 'cost_from' in invalid_cost.data
        assert reversed_cost.status_code == 400
        assert 'cost_to' in reversed_cost.data

    def test_validates_cost_filters_against_model_precision(self, authenticated_client):
        valid_boundary = authenticated_client.get(self.endpoint, {'cost_from': '9999999999.99'})
        too_many_whole_digits = authenticated_client.get(self.endpoint, {'cost_from': '10000000000'})
        too_many_decimal_places = authenticated_client.get(self.endpoint, {'cost_to': '1.234'})

        assert valid_boundary.status_code == 200
        assert too_many_whole_digits.status_code == 400
        assert 'cost_from' in too_many_whole_digits.data
        assert too_many_decimal_places.status_code == 400
        assert 'cost_to' in too_many_decimal_places.data

    def test_paginates_maintenance_history_and_keeps_matching_count(self, authenticated_client, active_category):
        asset = make_asset(active_category, 'Paged Maintenance Asset')
        for index in range(12):
            AssetMaintenance.objects.create(
                asset=asset, issue_title=f'Paged repair {index}', reported_date='2025-01-01'
            )

        first = authenticated_client.get(self.endpoint)
        second = authenticated_client.get(self.endpoint, {'page': 2})

        assert first.data['count'] == 12
        assert len(first.data['results']) == 10
        assert len(second.data['results']) == 2


@pytest.mark.django_db
class TestReportExports:
    def test_xlsx_exports_include_all_filtered_rows_without_pagination(
        self, authenticated_client, active_category
    ):
        department = Department.objects.create(name='Export Department', code='EXP-D')
        employee = make_employee(department, employee_id='EMP-EXPORT')
        for index in range(12):
            asset = make_asset(active_category, f'Export Asset {index}')
            AssetAllocation.objects.create(
                asset=asset, employee=employee, assigned_date='2025-01-01', status='returned'
            )
            AssetMaintenance.objects.create(
                asset=asset, issue_title=f'Export Repair {index}', reported_date='2025-01-02'
            )

        report_params = {
            'asset-inventory': {'search': 'Export Asset'},
            'allocation': {'employee_id': 'EMP-EXPORT'},
            'maintenance': {'search': 'Export Repair'},
        }
        from io import BytesIO
        from zipfile import ZipFile
        from xml.etree import ElementTree as ET

        expected_files = {
            '[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml',
            'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml',
        }
        for report_name, filters in report_params.items():
            response = authenticated_client.get(
                f'/api/reports/{report_name}/export/', {**filters, 'format': 'xlsx', 'page': 1}
            )
            expected_filename = f'{report_name}-report.xlsx'
            if report_name == 'asset-inventory':
                expected_filename = 'asset-inventory-report.xlsx'
            assert response.status_code == 200
            assert expected_filename in response['Content-Disposition']
            assert response['Content-Type'].startswith(
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            )
            with ZipFile(BytesIO(response.content)) as workbook:
                assert workbook.testzip() is None
                assert expected_files.issubset(workbook.namelist())
                for name in expected_files:
                    ET.fromstring(workbook.read(name))
                sheet = ET.fromstring(workbook.read('xl/worksheets/sheet1.xml'))
            rows = sheet.findall('.//{http://schemas.openxmlformats.org/spreadsheetml/2006/main}row')
            assert len(rows) == 13

    def test_unsupported_export_format_is_rejected(self, authenticated_client):
        response = authenticated_client.get(
            '/api/reports/allocation/export/', {'format': 'pdf'}
        )
        assert response.status_code == 400
        assert 'format' in response.data

    def test_exports_include_meaningful_column_headers(self, authenticated_client, active_category):
        department = Department.objects.create(name='Header Department', code='HDR-D')
        employee = make_employee(department, employee_id='EMP-HEADER')
        asset = make_asset(active_category, 'Header Asset')
        AssetAllocation.objects.create(asset=asset, employee=employee, assigned_date='2025-01-01')
        AssetMaintenance.objects.create(asset=asset, issue_title='Header repair', reported_date='2025-01-02')

        expectations = (
            ('asset-inventory', 'Asset Tag'),
            ('allocation', 'Allocation ID'),
            ('maintenance', 'Maintenance ID'),
        )
        for report_name, heading in expectations:
            xlsx_response = authenticated_client.get(
                f'/api/reports/{report_name}/export/', {'format': 'xlsx'}
            )
            from io import BytesIO
            from zipfile import ZipFile
            from xml.etree import ElementTree as ET

            with ZipFile(BytesIO(xlsx_response.content)) as workbook:
                sheet = ET.fromstring(workbook.read('xl/worksheets/sheet1.xml'))
            assert heading in ''.join(sheet.itertext())

    @pytest.mark.parametrize('endpoint', [
        '/api/reports/asset-inventory/',
        '/api/reports/allocation/',
        '/api/reports/maintenance/',
        '/api/reports/asset-inventory/export/?format=xlsx',
        '/api/reports/allocation/export/?format=xlsx',
        '/api/reports/maintenance/export/?format=xlsx',
    ])
    def test_all_report_endpoints_require_authentication(self, endpoint):
        assert APIClient().get(endpoint).status_code == 401

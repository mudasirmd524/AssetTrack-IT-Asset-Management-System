
import pytest
from rest_framework.test import APIClient

from employees.models import Department, Designation, Employee


# --------------------------------------------------
# Fixtures
# --------------------------------------------------

@pytest.fixture
def authenticated_client(django_user_model):
    user = django_user_model.objects.create_user(
        email="testadmin@example.com",
        password="TestPass@123"
    )
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def department():
    return Department.objects.create(
        name="Information Technology",
        code="IT"
    )


@pytest.fixture
def second_department():
    return Department.objects.create(
        name="Human Resources",
        code="HR"
    )


@pytest.fixture
def designation(department):
    return Designation.objects.create(
        department=department,
        name="Python Developer",
        code="PY"
    )


@pytest.fixture
def employee(department, designation):
    return Employee.objects.create(
        employee_id="EMP001",
        first_name="Aarav",
        last_name="Sharma",
        email="aarav@example.com",
        phone="9876543210",
        department=department,
        designation=designation,
        joining_date="2025-06-16"
    )


# --------------------------------------------------
# Department API Tests
# --------------------------------------------------

@pytest.mark.django_db
class TestDepartmentAPI:

    def test_list_status_filter_does_not_write_debug_output(
        self, authenticated_client, capsys
    ):
        response = authenticated_client.get('/api/departments/?status=inactive')

        assert response.status_code == 200
        assert capsys.readouterr().out == ''

    def test_create_department(self, authenticated_client):
        response = authenticated_client.post(
            "/api/departments/",
            {
                "name": "Finance",
                "code": "FIN",
                "is_active": True
            },
            format="json"
        )
        assert response.status_code == 201
        assert Department.objects.filter(code="FIN").exists()

    def test_list_departments(self, authenticated_client, department):
        response = authenticated_client.get("/api/departments/")
        assert response.status_code == 200
        assert len(response.data) >= 1

    def test_retrieve_department(self, authenticated_client, department):
        response = authenticated_client.get(
            f"/api/departments/{department.id}/"
        )
        assert response.status_code == 200
        assert response.data["code"] == "IT"

    def test_update_department(self, authenticated_client, department):
        response = authenticated_client.patch(
            f"/api/departments/{department.id}/",
            {"name": "IT Operations"},
            format="json"
        )
        assert response.status_code == 200
        department.refresh_from_db()
        assert department.name == "IT Operations"

    def test_duplicate_department_code(
        self, authenticated_client, department
    ):
        response = authenticated_client.post(
            "/api/departments/",
            {
                "name": "Another Department",
                "code": "IT",
                "is_active": True
            },
            format="json"
        )
        assert response.status_code == 400

    def test_duplicate_department_name(
        self, authenticated_client, department
    ):
        response = authenticated_client.post(
            "/api/departments/",
            {
                "name": "Information Technology",
                "code": "IT2",
                "is_active": True
            },
            format="json"
        )
        assert response.status_code == 400

    def test_department_fields_are_required(self, authenticated_client):
        response = authenticated_client.post(
            "/api/departments/",
            {},
            format="json"
        )

        assert response.status_code == 400
        assert "name" in response.data
        assert "code" in response.data

    def test_department_values_are_trimmed(self, authenticated_client):
        response = authenticated_client.post(
            "/api/departments/",
            {
                "name": "  Finance Operations  ",
                "code": "  FINOPS  "
            },
            format="json"
        )

        assert response.status_code == 201
        department = Department.objects.get(code="FINOPS")
        assert department.name == "Finance Operations"
        assert department.code == "FINOPS"

    def test_department_name_is_case_and_space_insensitive(
        self, authenticated_client
    ):
        department = Department.objects.create(
            name="Archived Finance",
            code="AFIN",
            is_active=False
        )

        response = authenticated_client.post(
            "/api/departments/",
            {
                "name": "  archived finance ",
                "code": "AFIN2"
            },
            format="json"
        )

        assert response.status_code == 400
        assert "name" in response.data
        department.refresh_from_db()
        assert department.is_active is False
        assert department.code == "AFIN"

    def test_department_code_is_case_and_space_insensitive(
        self, authenticated_client, department
    ):
        response = authenticated_client.post(
            "/api/departments/",
            {
                "name": "Another Department",
                "code": "  it  "
            },
            format="json"
        )

        assert response.status_code == 400
        assert "code" in response.data

    def test_department_can_keep_its_normalized_values_on_edit(
        self, authenticated_client, department
    ):
        response = authenticated_client.patch(
            f"/api/departments/{department.id}/",
            {
                "name": "  information technology  ",
                "code": "  it  "
            },
            format="json"
        )

        assert response.status_code == 200
        department.refresh_from_db()
        assert department.name == "information technology"
        assert department.code == "it"

    def test_delete_department(self, authenticated_client):
        department = Department.objects.create(
            name="Temporary",
            code="TEMP"
        )
        response = authenticated_client.delete(
            f"/api/departments/{department.id}/"
        )
        assert response.status_code == 200
        department.refresh_from_db()
        assert department.is_active is False
        assert Department.objects.filter(id=department.id).exists()


# --------------------------------------------------
# Designation API Tests
# --------------------------------------------------

@pytest.mark.django_db
class TestDesignationAPI:

    def test_create_designation(
        self, authenticated_client, department
    ):
        response = authenticated_client.post(
            "/api/designations/",
            {
                "department": department.id,
                "name": "Backend Developer",
                "code": "BE",
                "is_active": True
            },
            format="json"
        )
        assert response.status_code == 201
        assert Designation.objects.filter(code="BE").exists()

    def test_list_designations(
        self, authenticated_client, designation
    ):
        response = authenticated_client.get("/api/designations/")
        assert response.status_code == 200
        assert len(response.data) >= 1

    def test_retrieve_designation(
        self, authenticated_client, designation
    ):
        response = authenticated_client.get(
            f"/api/designations/{designation.id}/"
        )
        assert response.status_code == 200

    def test_update_designation(
        self, authenticated_client, designation
    ):
        response = authenticated_client.patch(
            f"/api/designations/{designation.id}/",
            {"name": "Senior Python Developer"},
            format="json"
        )
        assert response.status_code == 200
        designation.refresh_from_db()
        assert designation.name == "Senior Python Developer"

    def test_delete_designation(
        self, authenticated_client, department
    ):
        designation = Designation.objects.create(
            department=department,
            name="Temporary Role",
            code="TEMP"
        )
        response = authenticated_client.delete(
            f"/api/designations/{designation.id}/"
        )
        assert response.status_code == 200
        designation.refresh_from_db()
        assert designation.is_active is False
        assert Designation.objects.filter(id=designation.id).exists()

    def test_restore_designation(self, authenticated_client, designation):
        designation.is_active = False
        designation.save(update_fields=['is_active'])

        response = authenticated_client.patch(
            f"/api/designations/{designation.id}/",
            {'is_active': True},
            format='json'
        )

        assert response.status_code == 200
        designation.refresh_from_db()
        assert designation.is_active is True

    def test_restore_rejected_when_department_is_inactive(
        self, authenticated_client, designation, department
    ):
        designation.is_active = False
        designation.save(update_fields=['is_active'])
        department.is_active = False
        department.save(update_fields=['is_active'])

        response = authenticated_client.patch(
            f"/api/designations/{designation.id}/",
            {'is_active': True},
            format='json'
        )

        assert response.status_code == 400
        assert 'department' in response.data
        designation.refresh_from_db()
        assert designation.is_active is False

    def test_deactivation_allowed_when_department_is_inactive(
        self, authenticated_client, designation, department
    ):
        department.is_active = False
        department.save(update_fields=['is_active'])

        response = authenticated_client.delete(
            f"/api/designations/{designation.id}/"
        )

        assert response.status_code == 200
        designation.refresh_from_db()
        assert designation.is_active is False

    def test_designation_status_filters(
        self, authenticated_client, department
    ):
        active = Designation.objects.create(
            department=department,
            name='Active Role',
            code='ACTIVE'
        )
        inactive = Designation.objects.create(
            department=department,
            name='Inactive Role',
            code='INACTIVE',
            is_active=False
        )

        active_response = authenticated_client.get(
            '/api/designations/?status=active'
        )
        inactive_response = authenticated_client.get(
            '/api/designations/?status=inactive'
        )
        all_response = authenticated_client.get(
            '/api/designations/?status=all'
        )

        assert [item['id'] for item in active_response.data] == [active.id]
        assert [item['id'] for item in inactive_response.data] == [inactive.id]
        assert {item['id'] for item in all_response.data} == {active.id, inactive.id}

    def test_designation_search_matches_name_code_and_department(
        self, authenticated_client, department
    ):
        designation = Designation.objects.create(
            department=department,
            name='Backend Developer',
            code='BE'
        )

        for term in ('Backend Developer', 'BE', department.name):
            response = authenticated_client.get(
                '/api/designations/',
                {'status': 'all', 'search': term}
            )

            assert response.status_code == 200
            assert designation.id in [item['id'] for item in response.data]

    def test_duplicate_designation_in_department(
        self, authenticated_client, department, designation
    ):
        response = authenticated_client.post(
            "/api/designations/",
            {
                "department": department.id,
                "name": "Python Developer",
                "code": "PY2",
                "is_active": True
            },
            format="json"
        )
        assert response.status_code == 400
        assert 'name' in response.data

    def test_duplicate_designation_name_in_inactive_record(
        self, authenticated_client, department
    ):
        inactive = Designation.objects.create(
            department=department,
            name='Archived Role',
            code='ARCHIVED',
            is_active=False
        )

        response = authenticated_client.post(
            '/api/designations/',
            {
                'department': department.id,
                'name': 'archived role',
                'code': 'ARCH2',
                'is_active': True
            },
            format='json'
        )

        assert response.status_code == 400
        assert 'name' in response.data
        inactive.refresh_from_db()
        assert inactive.is_active is False

    def test_duplicate_designation_code_in_inactive_record(
        self, authenticated_client, department
    ):
        Designation.objects.create(
            department=department,
            name='Archived Role',
            code='ARCHIVED',
            is_active=False
        )

        response = authenticated_client.post(
            '/api/designations/',
            {
                'department': department.id,
                'name': 'Another Role',
                'code': ' archived ',
                'is_active': True
            },
            format='json'
        )

        assert response.status_code == 400
        assert 'code' in response.data

    def test_editing_same_designation_does_not_match_itself(
        self, authenticated_client, designation
    ):
        response = authenticated_client.patch(
            f"/api/designations/{designation.id}/",
            {
                'department': designation.department_id,
                'name': designation.name,
                'code': designation.code,
                'is_active': designation.is_active
            },
            format='json'
        )

        assert response.status_code == 200

    def test_inactive_department_rejected_on_create(
        self, authenticated_client
    ):
        department = Department.objects.create(
            name='Inactive Department',
            code='INACT',
            is_active=False
        )

        response = authenticated_client.post(
            '/api/designations/',
            {
                'department': department.id,
                'name': 'New Role',
                'code': 'NEW',
                'is_active': True
            },
            format='json'
        )

        assert response.status_code == 400
        assert 'department' in response.data

    def test_inactive_department_rejected_on_edit(
        self, authenticated_client, designation, department
    ):
        department.is_active = False
        department.save(update_fields=['is_active'])

        response = authenticated_client.patch(
            f"/api/designations/{designation.id}/",
            {'name': 'Updated Role'},
            format='json'
        )

        assert response.status_code == 400
        assert 'department' in response.data

# --------------------------------------------------
# Employee API Tests
# --------------------------------------------------

@pytest.mark.django_db
class TestEmployeeAPI:

    def test_create_employee(
        self, authenticated_client, department, designation
    ):
        response = authenticated_client.post(
            "/api/employees/",
            {
                "employee_id": "EMP001",
                "first_name": "Aarav",
                "last_name": "Sharma",
                "email": "aarav@example.com",
                "phone": "9876543210",
                "is_active": True,
                "department": department.id,
                "designation": designation.id,
                "joining_date": "2025-06-16"
            },
            format="json"
        )
        assert response.status_code == 201
        assert Employee.objects.filter(employee_id="EMP001").exists()

    def test_list_employees(self, authenticated_client, employee):
        response = authenticated_client.get("/api/employees/")
        assert response.status_code == 200
        assert len(response.data) >= 1

    def test_retrieve_employee(
        self, authenticated_client, employee
    ):
        response = authenticated_client.get(
            f"/api/employees/{employee.id}/"
        )
        assert response.status_code == 200
        assert response.data["employee_id"] == "EMP001"

    def test_update_employee(
        self, authenticated_client, employee
    ):
        response = authenticated_client.patch(
            f"/api/employees/{employee.id}/",
            {"phone": "9999999999"},
            format="json"
        )
        assert response.status_code == 200
        employee.refresh_from_db()
        assert employee.phone == "9999999999"

    def test_delete_employee(
        self, authenticated_client, employee
    ):
        response = authenticated_client.delete(
            f"/api/employees/{employee.id}/"
        )
        assert response.status_code == 200
        employee.refresh_from_db()
        assert employee.is_active is False
        assert Employee.objects.filter(id=employee.id).exists()

    def test_restore_employee(self, authenticated_client, employee):
        employee.is_active = False
        employee.save(update_fields=['is_active'])

        response = authenticated_client.patch(
            f"/api/employees/{employee.id}/",
            {'is_active': True},
            format='json'
        )

        assert response.status_code == 200
        employee.refresh_from_db()
        assert employee.is_active is True

    def test_employee_status_filters(
        self, authenticated_client, department, designation
    ):
        active = Employee.objects.create(
            employee_id='EMP100',
            first_name='Active',
            last_name='Employee',
            email='active.employee@example.com',
            department=department,
            designation=designation,
            joining_date='2025-06-16'
        )
        inactive = Employee.objects.create(
            employee_id='EMP101',
            first_name='Inactive',
            last_name='Employee',
            email='inactive.employee@example.com',
            department=department,
            designation=designation,
            joining_date='2025-06-16',
            is_active=False
        )

        active_response = authenticated_client.get('/api/employees/?status=active')
        inactive_response = authenticated_client.get('/api/employees/?status=inactive')
        all_response = authenticated_client.get('/api/employees/?status=all')

        assert [item['id'] for item in active_response.data] == [active.id]
        assert [item['id'] for item in inactive_response.data] == [inactive.id]
        assert {item['id'] for item in all_response.data} == {active.id, inactive.id}

    def test_employee_search_matches_employee_and_related_fields(
        self, authenticated_client, employee
    ):
        for term in (
            employee.employee_id,
            employee.first_name,
            employee.last_name,
            employee.email,
            employee.department.name,
            employee.designation.name,
        ):
            response = authenticated_client.get(
                '/api/employees/',
                {'status': 'all', 'search': term}
            )

            assert response.status_code == 200
            assert employee.id in [item['id'] for item in response.data]

    def test_duplicate_employee_id(
        self, authenticated_client, department, designation, employee
    ):
        response = authenticated_client.post(
            "/api/employees/",
            {
                "employee_id": "EMP001",
                "first_name": "Rahul",
                "last_name": "Kumar",
                "email": "rahul@example.com",
                "department": department.id,
                "designation": designation.id,
                "joining_date": "2025-06-16"
            },
            format="json"
        )
        assert response.status_code == 400
        assert 'employee_id' in response.data

    def test_duplicate_employee_email(
        self, authenticated_client, department, designation, employee
    ):
        response = authenticated_client.post(
            "/api/employees/",
            {
                "employee_id": "EMP002",
                "first_name": "Rahul",
                "last_name": "Kumar",
                "email": "aarav@example.com",
                "department": department.id,
                "designation": designation.id,
                "joining_date": "2025-06-16"
            },
            format="json"
        )
        assert response.status_code == 400
        assert 'email' in response.data

    def test_duplicate_employee_id_in_inactive_record(
        self, authenticated_client, department, designation, employee
    ):
        employee.is_active = False
        employee.save(update_fields=['is_active'])

        response = authenticated_client.post(
            '/api/employees/',
            {
                'employee_id': employee.employee_id,
                'first_name': 'Duplicate',
                'last_name': 'Employee',
                'email': 'duplicate.id@example.com',
                'department': department.id,
                'designation': designation.id,
                'joining_date': '2025-06-16'
            },
            format='json'
        )

        assert response.status_code == 400
        assert 'employee_id' in response.data

    def test_duplicate_employee_email_in_inactive_record(
        self, authenticated_client, department, designation, employee
    ):
        employee.is_active = False
        employee.save(update_fields=['is_active'])

        response = authenticated_client.post(
            '/api/employees/',
            {
                'employee_id': 'EMP102',
                'first_name': 'Duplicate',
                'last_name': 'Employee',
                'email': employee.email,
                'department': department.id,
                'designation': designation.id,
                'joining_date': '2025-06-16'
            },
            format='json'
        )

        assert response.status_code == 400
        assert 'email' in response.data

    def test_employee_update_excludes_own_unique_values(
        self, authenticated_client, employee
    ):
        response = authenticated_client.patch(
            f"/api/employees/{employee.id}/",
            {
                'employee_id': employee.employee_id,
                'email': employee.email
            },
            format='json'
        )

        assert response.status_code == 200

    def test_invalid_employee_email(
        self, authenticated_client, department, designation
    ):
        response = authenticated_client.post(
            "/api/employees/",
            {
                "employee_id": "EMP003",
                "first_name": "Rahul",
                "last_name": "Kumar",
                "email": "invalid-email",
                "department": department.id,
                "designation": designation.id,
                "joining_date": "2025-06-16"
            },
            format="json"
        )
        assert response.status_code == 400

    def test_inactive_department_rejected(
        self, authenticated_client, department, designation
    ):
        department.is_active = False
        department.save()

        response = authenticated_client.post(
            "/api/employees/",
            {
                "employee_id": "EMP004",
                "first_name": "Rahul",
                "last_name": "Kumar",
                "email": "rahul@example.com",
                "department": department.id,
                "designation": designation.id,
                "joining_date": "2025-06-16"
            },
            format="json"
        )
        assert response.status_code == 400

    def test_inactive_department_rejected_on_update(
        self, authenticated_client, employee, department
    ):
        department.is_active = False
        department.save(update_fields=['is_active'])

        response = authenticated_client.patch(
            f"/api/employees/{employee.id}/",
            {'phone': '9999999999'},
            format='json'
        )

        assert response.status_code == 400
        assert 'department' in response.data

    def test_inactive_designation_rejected_on_update(
        self, authenticated_client, employee, designation
    ):
        designation.is_active = False
        designation.save(update_fields=['is_active'])

        response = authenticated_client.patch(
            f"/api/employees/{employee.id}/",
            {'phone': '9999999999'},
            format='json'
        )

        assert response.status_code == 400
        assert 'designation' in response.data

    def test_inactive_designation_rejected(
        self, authenticated_client, department, designation
    ):
        designation.is_active = False
        designation.save()

        response = authenticated_client.post(
            "/api/employees/",
            {
                "employee_id": "EMP005",
                "first_name": "Rahul",
                "last_name": "Kumar",
                "email": "rahul@example.com",
                "department": department.id,
                "designation": designation.id,
                "joining_date": "2025-06-16"
            },
            format="json"
        )
        assert response.status_code == 400

    def test_designation_department_mismatch(
        self, authenticated_client, department,
        second_department, designation
    ):
        response = authenticated_client.post(
            "/api/employees/",
            {
                "employee_id": "EMP006",
                "first_name": "Rahul",
                "last_name": "Kumar",
                "email": "rahul@example.com",
                "department": second_department.id,
                "designation": designation.id,
                "joining_date": "2025-06-16"
            },
            format="json"
        )
        assert response.status_code == 400

    def test_designation_department_mismatch_on_update(
        self, authenticated_client, employee, second_department
    ):
        response = authenticated_client.patch(
            f"/api/employees/{employee.id}/",
            {'department': second_department.id},
            format='json'
        )

        assert response.status_code == 400
        assert 'designation' in response.data


# --------------------------------------------------
# Authentication Tests
# --------------------------------------------------

@pytest.mark.django_db
class TestEmployeeAuthentication:

    def test_unauthenticated_employee_list(self):
        client = APIClient()
        response = client.get("/api/employees/")
        assert response.status_code == 401

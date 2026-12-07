
from rest_framework.exceptions import ValidationError


def validate_active_department(department):
    if not department.is_active:
        raise ValidationError({
            'department': 'Selected department is inactive.'
        })


def validate_designation_department(designation, department):
    if designation.department_id != department.id:
        raise ValidationError({
            'designation': 'Selected designation does not belong to the selected department.'
        })


def validate_active_designation(designation):
    if not designation.is_active:
        raise ValidationError({
            'designation': 'Selected designation is inactive.'
        })

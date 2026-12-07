
from rest_framework.exceptions import ValidationError

from .models import Designation


def validate_active_department(department):
    if not department.is_active:
        raise ValidationError({
            'department': 'Selected department is inactive.'
        })


def validate_designation_department(designation, department):
    if designation.department_id != department.id:
        raise ValidationError({
            'designation': (
                'Selected designation does not belong '
                'to the selected department.'
            )
        })


def validate_active_designation(designation):
    if not designation.is_active:
        raise ValidationError({
            'designation': 'Selected designation is inactive.'
        })


def validate_unique_designation(department, name, instance=None):
    queryset = Designation.objects.filter(
        department=department,
        name__iexact=name
    )

    if instance:
        queryset = queryset.exclude(pk=instance.pk)

    if queryset.exists():
        raise ValidationError({
            'name': 'This designation already exists in this department.'
        })


def validate_unique_designation_code(department, code, instance=None):
    queryset = Designation.objects.filter(
        department=department,
        code__iexact=code
    )

    if instance:
        queryset = queryset.exclude(pk=instance.pk)

    if queryset.exists():
        raise ValidationError({
            'code': 'This designation code already exists in this department.'
        })

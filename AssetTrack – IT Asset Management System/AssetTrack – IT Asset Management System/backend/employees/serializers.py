
from rest_framework import serializers
from django.db.models.functions import Lower, Trim

from .models import Department, Designation, Employee

from .validators import (
    validate_active_department,
    validate_active_designation,
    validate_designation_department,
    validate_unique_designation,
    validate_unique_designation_code,
)


class DepartmentSerializer(serializers.ModelSerializer):
    name = serializers.CharField(validators=[])
    code = serializers.CharField(validators=[])

    class Meta:
        model = Department
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_name(self, value):
        return self._validate_unique_normalized_value('name', value)

    def validate_code(self, value):
        return self._validate_unique_normalized_value('code', value)

    def _validate_unique_normalized_value(self, field_name, value):
        normalized_value = value.strip()
        queryset = Department.objects.annotate(
            _normalized_value=Lower(Trim(field_name))
        ).filter(_normalized_value=normalized_value.lower())

        if self.instance is not None:
            queryset = queryset.exclude(pk=self.instance.pk)

        if queryset.exists():
            field_label = 'name' if field_name == 'name' else 'code'
            raise serializers.ValidationError(
                f'A department with this {field_label} already exists, '
                'including inactive departments.'
            )

        return normalized_value

class DesignationSerializer(serializers.ModelSerializer):

    department_name = serializers.CharField(
        source='department.name',
        read_only=True
    )

    class Meta:
        model = Designation
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        department = attrs.get(
            'department',
            getattr(self.instance, 'department', None)
        )

        name = attrs.get(
            'name',
            getattr(self.instance, 'name', None)
        )

        code = attrs.get(
            'code',
            getattr(self.instance, 'code', None)
        )

        if department:
            validate_active_department(department)

        if department and name:
            validate_unique_designation(
                department,
                name,
                self.instance
            )

        if department and code:
            validate_unique_designation_code(
                department,
                code,
                self.instance
            )

        return attrs


class EmployeeSerializer(serializers.ModelSerializer):

    department_name = serializers.CharField(
        source='department.name',
        read_only=True
    )

    designation_name = serializers.CharField(
        source='designation.name',
        read_only=True
    )

    class Meta:
        model = Employee
        fields = '__all__'
        read_only_fields = [
            'id',
            'created_at',
            'updated_at',
        ]

    def validate(self, attrs):
        department = attrs.get(
            'department',
            getattr(self.instance, 'department', None)
        )

        designation = attrs.get(
            'designation',
            getattr(self.instance, 'designation', None)
        )

        if department and designation:
            validate_active_department(department)
            validate_active_designation(designation)
            validate_designation_department(
                designation,
                department
            )

        return attrs

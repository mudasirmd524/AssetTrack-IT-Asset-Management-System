
from rest_framework.response import Response
from rest_framework import status

from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated


from .models import Department, Designation, Employee
from .serializers import (
    DepartmentSerializer,
    DesignationSerializer,
    EmployeeSerializer,
)



class DepartmentViewSet(viewsets.ModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [IsAuthenticated]
    search_fields = ['name', 'code']
    filterset_fields = ['is_active']
    ordering_fields = ['name', 'created_at']

    def get_queryset(self):
        queryset = super().get_queryset()

        # Detail actions should access both active and inactive records
        if self.action != 'list':
            return queryset

        status_filter = self.request.query_params.get('status', 'active')

        if status_filter == 'active':
            return queryset.filter(is_active=True)

        elif status_filter == 'inactive':
            return queryset.filter(is_active=False)

        elif status_filter == 'all':
            return queryset

        return queryset.none()
    

    def destroy(self, request, *args, **kwargs):
        department = self.get_object()
        department.is_active = False
        department.save(update_fields=['is_active'])

        return Response(
            {'message': 'Department deactivated successfully.'},
            status=status.HTTP_200_OK
        )



class DesignationViewSet(viewsets.ModelViewSet):
    queryset = Designation.objects.select_related('department').all()
    serializer_class = DesignationSerializer
    permission_classes = [IsAuthenticated]
    search_fields = ['name', 'code', 'department__name']
    filterset_fields = ['department', 'is_active']
    ordering_fields = ['name', 'created_at']

    def get_queryset(self):
        queryset = super().get_queryset()

        if self.action != 'list':
            return queryset

        status_filter = self.request.query_params.get('status', 'active')

        if status_filter == 'active':
            return queryset.filter(is_active=True)
        if status_filter == 'inactive':
            return queryset.filter(is_active=False)
        if status_filter == 'all':
            return queryset

        return queryset.none()

    def destroy(self, request, *args, **kwargs):
        designation = self.get_object()
        designation.is_active = False
        designation.save(update_fields=['is_active'])
        return Response(
            {'message': 'Designation deactivated successfully.'},
            status=status.HTTP_200_OK
        )


class EmployeeViewSet(viewsets.ModelViewSet):
    queryset = Employee.objects.select_related(
        'department',
        'designation'
    ).all()
    serializer_class = EmployeeSerializer
    permission_classes = [IsAuthenticated]
    search_fields = [
        'employee_id',
        'first_name',
        'last_name',
        'email',
        'department__name',
        'designation__name',
    ]
    filterset_fields = [
        'department',
        'designation',
        'is_active',
    ]
    ordering_fields = ['employee_id', 'joining_date', 'created_at']

    def get_queryset(self):
        queryset = super().get_queryset()

        if self.action != 'list':
            return queryset

        status_filter = self.request.query_params.get('status', 'active')

        if status_filter == 'active':
            return queryset.filter(is_active=True)
        if status_filter == 'inactive':
            return queryset.filter(is_active=False)
        if status_filter == 'all':
            return queryset

        return queryset.none()

    def destroy(self, request, *args, **kwargs):
        employee = self.get_object()
        employee.is_active = False
        employee.save(update_fields=['is_active'])

        return Response(
            {'message': 'Employee deactivated successfully.'},
            status=status.HTTP_200_OK
        )

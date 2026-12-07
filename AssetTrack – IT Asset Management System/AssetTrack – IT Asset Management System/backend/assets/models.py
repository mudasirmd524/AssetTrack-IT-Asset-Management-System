from django.db import models


class AssetCategory(models.Model):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'Asset Category'
        verbose_name_plural = 'Asset Categories'

    def __str__(self):
        return self.name



class Asset(models.Model):

    STATUS_CHOICES = [
        ('available', 'Available'),
        ('allocated', 'Allocated'),
        ('under_maintenance', 'Under Maintenance'),
        ('retired', 'Retired'),
        ('lost', 'Lost'),
    ]

    # asset_tag = models.CharField(max_length=30, unique=True)
    asset_tag = models.CharField(
        max_length=30,
        unique=True,
        null=True,
        blank=True,
        default=None
    )

    name = models.CharField(max_length=150)

    category = models.ForeignKey(
        AssetCategory,
        on_delete=models.PROTECT,
        related_name='assets'
    )

    brand = models.CharField(max_length=100, blank=True)
    model = models.CharField(max_length=100, blank=True)
    serial_number = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True
    )

    purchase_date = models.DateField(null=True, blank=True)
    purchase_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True
    )

    vendor = models.CharField(max_length=150, blank=True)
    invoice_number = models.CharField(max_length=100, blank=True)

    warranty_start_date = models.DateField(null=True, blank=True)
    warranty_end_date = models.DateField(null=True, blank=True)

    description = models.TextField(blank=True)

    status = models.CharField(
        max_length=30,
        choices=STATUS_CHOICES,
        default='available'
    )

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['asset_tag']

    def __str__(self):
        return f'{self.asset_tag} - {self.name}'

    
    def save(self, *args, **kwargs):
        is_new = self.pk is None

        super().save(*args, **kwargs)

        if is_new and not self.asset_tag:
            self.asset_tag = f'AST-{self.pk:04d}'
            super().save(update_fields=['asset_tag'])




class AssetAllocation(models.Model):

    STATUS_CHOICES = [
        ('allocated', 'Allocated'),
        ('returned', 'Returned'),
    ]

    asset = models.ForeignKey(
        Asset,
        on_delete=models.PROTECT,
        related_name='allocations'
    )

    employee = models.ForeignKey(
        'employees.Employee',
        on_delete=models.PROTECT,
        related_name='asset_allocations'
    )

    assigned_date = models.DateField()

    expected_return_date = models.DateField(
        null=True,
        blank=True
    )

    returned_date = models.DateField(
        null=True,
        blank=True
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='allocated'
    )

    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-assigned_date']
        constraints = [
            models.UniqueConstraint(
                fields=['asset'],
                condition=models.Q(status='allocated'),
                name='unique_active_allocation_per_asset'
            )
        ]

    def __str__(self):
        return f'{self.asset.asset_tag} - {self.employee.employee_id}'




class AssetMaintenance(models.Model):

    STATUS_CHOICES = [
        ('open', 'Open'),
        ('in_progress', 'In Progress'),
        ('completed', 'Completed'),
    ]

    asset = models.ForeignKey(
        Asset,
        on_delete=models.PROTECT,
        related_name='maintenance_records'
    )

    issue_title = models.CharField(max_length=150)
    description = models.TextField(blank=True)

    reported_date = models.DateField()

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='open'
    )

    vendor = models.CharField(max_length=150, blank=True)

    cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True
    )

    completed_date = models.DateField(
        null=True,
        blank=True
    )

    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-reported_date']

    def __str__(self):
        return f'{self.asset.asset_tag} - {self.issue_title}'

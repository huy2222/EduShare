package org.example.edushare.feature.academic.service;

import org.example.edushare.feature.academic.dto.FacultyOptionResponse;
import org.example.edushare.feature.academic.dto.MajorOptionResponse;
import org.example.edushare.feature.academic.dto.SubjectOptionResponse;
import org.example.edushare.feature.academic.entity.Faculty;
import org.example.edushare.feature.academic.entity.Major;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.academic.repository.FacultyRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AcademicCatalogServiceTest {
    @Mock FacultyRepository faculties;

    @Test
    void returnsTheFullFacultyMajorSubjectHierarchyInDisplayOrder() {
        Faculty engineering = Faculty.builder().id("eng").code("ENG").name("Engineering").build();
        Faculty arts = Faculty.builder().id("arts").code("ART").name("Arts").build();
        Major software = Major.builder().id("software").code("SE").name("Software").build();
        Major hardware = Major.builder().id("hardware").code("HW").name("Hardware").build();
        engineering.addMajor(software);
        engineering.addMajor(hardware);
        software.addSubject(Subject.builder().id("subject-b").code("B200").name("Second").credits(3).build());
        software.addSubject(Subject.builder().id("subject-a").code("A100").name("First").credits(4).build());
        when(faculties.findAll()).thenReturn(List.of(engineering, arts));

        List<FacultyOptionResponse> result = new AcademicCatalogService(faculties).getFaculties();

        assertThat(result).extracting(FacultyOptionResponse::getName)
                .containsExactly("Arts", "Engineering");
        assertThat(result.get(1).getMajors()).extracting(MajorOptionResponse::getName)
                .containsExactly("Hardware", "Software");
        assertThat(result.get(1).getMajors().get(1).getSubjects())
                .extracting(SubjectOptionResponse::getCode).containsExactly("A100", "B200");
        assertThat(result.get(1).getMajors().get(1).getSubjects().get(0).getCredits())
                .isEqualTo(4);
    }
}
